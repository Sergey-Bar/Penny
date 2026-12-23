import crypto from "node:crypto";
import { PgBoss, type Job } from "pg-boss";
import { createPgClient, type SqlClient } from "../client";
import { DomainError } from "../runtime/errors";
import { JOB_SCHEDULES, findJobDefinition, type JobDefinition } from "./registry";

export interface WorkerHeartbeat {
  workerId: string;
  kind: string;
  lastSeenAt: string;
}

export async function recordWorkerHeartbeat(
  client: SqlClient,
  input: { workerId: string; kind: string; metadata?: Record<string, unknown> },
): Promise<void> {
  await client.query(
    `INSERT INTO worker_heartbeats (worker_id, kind, last_seen_at, metadata)
     VALUES ($1, $2, now(), $3::jsonb)
     ON CONFLICT (worker_id) DO UPDATE SET last_seen_at = now(), kind = EXCLUDED.kind, metadata = EXCLUDED.metadata`,
    [input.workerId, input.kind, JSON.stringify(input.metadata ?? {})],
  );
}

export async function latestWorkerHeartbeat(
  client: SqlClient,
  kind?: string,
): Promise<{ workerId: string; kind: string; ageSeconds: number } | null> {
  const row = await client.get<{
    worker_id: string;
    kind: string;
    age: string | null;
  }>(
    kind
      ? `SELECT worker_id, kind, EXTRACT(EPOCH FROM (now() - last_seen_at))::text AS age
           FROM worker_heartbeats WHERE kind = $1 ORDER BY last_seen_at DESC LIMIT 1`
      : `SELECT worker_id, kind, EXTRACT(EPOCH FROM (now() - last_seen_at))::text AS age
           FROM worker_heartbeats ORDER BY last_seen_at DESC LIMIT 1`,
    kind ? [kind] : [],
  );
  if (!row) return null;
  return {
    workerId: row.worker_id,
    kind: row.kind,
    ageSeconds: row.age === null ? Number.POSITIVE_INFINITY : Math.round(Number(row.age)),
  };
}

export interface StartWorkerOptions {
  connectionString: string;
  handlers: Record<string, (job: { id: string; name: string; data: unknown }) => Promise<void>>;
  workerId?: string;
  kind?: string;
  heartbeatIntervalMs?: number;
  schedules?: readonly { name: string; cron: string; data?: object }[];
  max?: number;
}

export interface RunningWorker {
  workerId: string;
  boss: PgBoss;
  client: SqlClient;
  stop: (options?: { timeoutMs?: number }) => Promise<void>;
}

/**
 * Starts pg-boss with typed queues, retry/backoff, dead-letter queues, worker-only schedules and
 * a heartbeat row. Graceful stop drains running jobs and closes both connections.
 */
export async function startWorker(options: StartWorkerOptions): Promise<RunningWorker> {
  const workerId = options.workerId ?? `worker-${crypto.randomUUID().slice(0, 8)}`;
  const kind = options.kind ?? "v3";
  const client = createPgClient({
    connectionString: options.connectionString,
    max: 3,
    applicationName: `penny-v3-worker-${kind}`,
  });
  const boss = new PgBoss({
    connectionString: options.connectionString,
    schema: "pgboss",
    max: options.max ?? 4,
  });
  boss.on("error", (error) => console.error("[penny-jobs] pg-boss error:", error.message));
  await boss.start();

  const queueNames = new Set<string>();
  for (const name of Object.keys(options.handlers)) {
    const definition = findJobDefinition(name);
    if (!definition) {
      await boss.stop({ graceful: true, timeout: 5_000 });
      await client.close();
      throw new DomainError(`Unknown job handler: ${name}`, "internal", 500);
    }
    queueNames.add(name);
    if (definition.deadLetter) queueNames.add(definition.deadLetter);
  }
  // A queue's dead-letter target must exist before the queue that references it.
  for (const queue of [...queueNames].sort((a, b) =>
    a === "dead_letter" ? -1 : b === "dead_letter" ? 1 : a.localeCompare(b),
  )) {
    await createQueueFromDefinition(boss, queue);
  }

  for (const [name, handler] of Object.entries(options.handlers)) {
    const definition = findJobDefinition(name) as JobDefinition<unknown>;
    await boss.work<unknown>(
      name,
      { batchSize: definition.concurrency },
      async (jobs: Job<unknown>[]) => {
        for (const job of jobs) {
          const data = definition.parse(job.data);
          await handler({ id: job.id, name: job.name, data });
        }
      },
    );
  }

  for (const schedule of options.schedules ?? JOB_SCHEDULES) {
    if (!options.handlers[schedule.name]) continue;
    await boss.schedule(schedule.name, schedule.cron, (schedule.data ?? {}) as object, {
      key: schedule.name,
    });
  }

  await recordWorkerHeartbeat(client, { workerId, kind, metadata: { queues: [...queueNames] } });
  const heartbeatMs = options.heartbeatIntervalMs ?? 10_000;
  const heartbeat = setInterval(() => {
    void recordWorkerHeartbeat(client, {
      workerId,
      kind,
      metadata: { queues: [...queueNames] },
    }).catch((error) => console.error("[penny-jobs] heartbeat failed:", (error as Error).message));
  }, heartbeatMs);
  heartbeat.unref();

  let stopped = false;
  return {
    workerId,
    boss,
    client,
    async stop(stopOptions = {}) {
      if (stopped) return;
      stopped = true;
      clearInterval(heartbeat);
      try {
        await boss.stop({ graceful: true, timeout: stopOptions.timeoutMs ?? 30_000 });
      } finally {
        await client.close();
      }
    },
  };
}

async function createQueueFromDefinition(boss: PgBoss, name: string): Promise<void> {
  const definition = findJobDefinition(name);
  const options = definition
    ? {
        expireInSeconds: definition.timeoutSeconds,
        retryLimit: definition.retryLimit,
        retryDelay: definition.retryDelaySeconds,
        retryBackoff: definition.retryBackoff,
        deadLetter: definition.deadLetter,
      }
    : { retryLimit: 3, retryDelay: 5 };
  await boss.createQueue(name, options);
}

export interface SendJobInput<T> {
  definition: JobDefinition<T>;
  data: T;
  idempotencyKey?: string;
}

/** Sends a typed job. The caller supplies an idempotency/singleton key per bucket. */
export async function sendTypedJob<T>(
  boss: PgBoss,
  input: SendJobInput<T>,
): Promise<string | null> {
  const { definition, data } = input;
  const parsed = definition.parse(data);
  if (definition.deadLetter) await createQueueFromDefinition(boss, definition.deadLetter);
  await createQueueFromDefinition(boss, definition.name);
  return boss.send(definition.name, parsed as object, {
    singletonKey: input.idempotencyKey,
    expireInSeconds: definition.timeoutSeconds,
    retryLimit: definition.retryLimit,
    retryDelay: definition.retryDelaySeconds,
    retryBackoff: definition.retryBackoff,
    priority: definition.priority,
    deadLetter: definition.deadLetter,
  });
}

interface SenderGlobal {
  __pennyHttpJobBoss?: { url: string; boss: Promise<PgBoss> };
}

/**
 * Sends a typed job from the HTTP process through a lazily-started sender-only PgBoss
 * connection (one per process and connection string). The worker still owns execution.
 */
export async function sendTypedJobFromConnection<T>(
  connectionString: string,
  input: SendJobInput<T>,
): Promise<string | null> {
  const holder = globalThis as unknown as SenderGlobal;
  const existing = holder.__pennyHttpJobBoss;
  let boss: Promise<PgBoss>;
  if (existing && existing.url === connectionString) {
    boss = existing.boss;
  } else {
    const created = new PgBoss({ connectionString, schema: "pgboss", max: 2 });
    created.on("error", (error) => console.error("[penny-jobs] http sender error:", error.message));
    boss = created.start().then(() => created);
    holder.__pennyHttpJobBoss = { url: connectionString, boss };
  }
  return sendTypedJob(await boss, input);
}
