import {
  cleanupExpiredSessions,
  cleanupRateLimitBuckets,
  createPgClient,
  dispatchOutbox,
  pruneIdempotencyKeys,
  startWorker,
  withWorkspaceTransaction,
  type RunningWorker,
  type SqlClient,
} from "@penny/db";
import { recordJobMetric } from "@/server/observability/metrics";
import { incrementCounter } from "@/server/v3/ops/metrics";

export interface OutboxLikeEvent {
  eventId: string;
  topic: string;
  workspaceId: string;
}

export interface WorkerTaskClient {
  connectionString: string;
  client: SqlClient;
}

/**
 * A deliberately idempotent outbox consumer. Real side effects (push/email/enqueue) plug in here
 * keyed by event_id; the default records only the topic metric, so a redelivery after a crash
 * before the processed mark is harmless.
 */
export async function processOutboxEvent(event: OutboxLikeEvent): Promise<void> {
  incrementCounter("v3_outbox_events_total", { outcome: "processed" });
  incrementCounter("v3_outbox_topics_total", { kind: event.topic.slice(0, 60) });
}

async function pruneIdempotencyAllWorkspaces(client: SqlClient): Promise<number> {
  const workspaces = await client.all<{ id: string }>(
    "SELECT id::text AS id FROM workspaces ORDER BY id",
  );
  let removed = 0;
  for (const workspace of workspaces) {
    removed += await withWorkspaceTransaction(
      client,
      { workspaceId: workspace.id, actor: "system", principalType: "system" },
      (tx) => pruneIdempotencyKeys(tx, workspace.id),
    );
  }
  return removed;
}

/**
 * Starts the v3 worker: pg-boss scheduler + workers for outbox dispatch and maintenance. The HTTP
 * process never owns this timer; it only sends typed jobs and writes outbox events.
 */
export async function startV3Worker(options: {
  connectionString: string;
  workerId?: string;
  taskConnectionString?: string;
}): Promise<{ worker: RunningWorker; close: () => Promise<void> }> {
  const taskClient = createPgClient({
    connectionString: options.taskConnectionString ?? options.connectionString,
    max: 4,
    applicationName: "penny-v3-worker-tasks",
  });
  const worker = await startWorker({
    connectionString: options.connectionString,
    workerId: options.workerId,
    kind: "v3",
    handlers: {
      outbox_dispatch: async () => {
        const started = Date.now();
        try {
          await dispatchOutbox(taskClient, (event) =>
            processOutboxEvent({
              eventId: event.eventId,
              topic: event.topic,
              workspaceId: event.workspaceId,
            }),
          );
          recordJobMetric("outbox_dispatch", "ok", Date.now() - started);
        } catch (error) {
          recordJobMetric("outbox_dispatch", "error", Date.now() - started);
          throw error;
        }
      },
      maintenance: async (job) => {
        const started = Date.now();
        const data = job.data as { target?: string };
        try {
          if (data.target === "sessions") await cleanupExpiredSessions(taskClient);
          else if (data.target === "rate_limits") await cleanupRateLimitBuckets(taskClient);
          else if (data.target === "idempotency") await pruneIdempotencyAllWorkspaces(taskClient);
          else if (data.target === "analyze") await taskClient.query("ANALYZE");
          recordJobMetric("maintenance", "ok", Date.now() - started);
        } catch (error) {
          recordJobMetric("maintenance", "error", Date.now() - started);
          throw error;
        }
      },
    },
  });
  return {
    worker,
    close: async () => {
      await worker.stop();
      await taskClient.close();
    },
  };
}

const isMain = process.argv[1] && /workers[\\/]run\.(ts|js|mjs)$/.test(process.argv[1]);
if (isMain) {
  const connectionString = process.env.PENNY_DATABASE_URL;
  if (!connectionString) {
    console.error("[v3-worker] PENNY_DATABASE_URL is not set");
    process.exit(1);
  }
  const running = await startV3Worker({
    connectionString,
    workerId: process.env.PENNY_WORKER_ID,
    taskConnectionString: process.env.PENNY_WORKER_TASK_DATABASE_URL,
  });
  console.log(`[v3-worker] started ${running.worker.workerId}`);
  const shutdown = async (signal: string) => {
    console.log(`[v3-worker] ${signal} received; draining`);
    try {
      await running.close();
      process.exit(0);
    } catch (error) {
      console.error("[v3-worker] shutdown failed:", (error as Error).message);
      process.exit(1);
    }
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}
