import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  dispatchOutbox,
  enqueueOutboxEvent,
  findJobDefinition,
  latestWorkerHeartbeat,
  maintenanceJob,
  outboxDispatchJob,
  outboxStats,
  sendTypedJob,
  withWorkspaceTransaction,
  type SqlClient,
} from "../../packages/db/src";
import { startV3Worker } from "@/server/v3/workers/run";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor<T>(
  probe: () => Promise<T | null | false | undefined>,
  timeoutMs = 15_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await probe();
    if (value) return value;
    if (Date.now() > deadline) throw new Error("timed out waiting for condition");
    await wait(100);
  }
}

describe("outbox dispatcher and pg-boss worker", () => {
  let testDb: TestDatabase;
  let client: SqlClient;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_jobs");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  });

  afterAll(async () => {
    await testDb?.close();
    await stopSharedPostgres();
  });

  const resetOutbox = () =>
    withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      tx.query("DELETE FROM outbox_events"),
    );

  it("declares typed jobs with timeouts, bounded retries, dead-letter and payload checks", () => {
    expect(findJobDefinition("outbox_dispatch")).toMatchObject({
      timeoutSeconds: 60,
      retryLimit: 3,
      retryDelaySeconds: 5,
      retryBackoff: true,
      deadLetter: "dead_letter",
    });
    expect(maintenanceJob.parse({ target: "sessions" })).toEqual({
      target: "sessions",
      workspaceId: undefined,
    });
    expect(() => maintenanceJob.parse({ target: "anything" })).toThrow(/target/);
    expect(() => outboxDispatchJob.parse({ limit: -1 })).toThrow(/positive integer/);
    expect(() => findJobDefinition("outbox_dispatch")?.parse("nope")).toThrow(/object payload/);
  });

  it("dispatches events at least once and supports dead-letter + retry backoff", async () => {
    await resetOutbox();
    await withWorkspaceTransaction(client, { workspaceId: "1" }, async (tx) => {
      await enqueueOutboxEvent(tx, {
        workspaceId: "1",
        topic: "transaction.created",
        payload: { a: 1 },
      });
      await enqueueOutboxEvent(tx, { workspaceId: "1", topic: "push.send", payload: { b: 2 } });
    });
    const seen: string[] = [];
    const report = await dispatchOutbox(client, async (event) => {
      seen.push(event.eventId);
    });
    expect(report).toMatchObject({ claimed: 2, processed: 2, retried: 0, dead: 0 });
    expect(new Set(seen).size).toBe(2);
    expect(await dispatchOutbox(client, async () => {})).toMatchObject({ claimed: 0 });

    await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      enqueueOutboxEvent(tx, { workspaceId: "1", topic: "retry.me", payload: {} }),
    );
    const attempted: string[] = [];
    const first = await dispatchOutbox(
      client,
      async (event) => {
        attempted.push(event.eventId);
        throw new Error("temporary failure");
      },
      { baseDelaySeconds: 1, maxAttempts: 2 },
    );
    expect(first).toMatchObject({ claimed: 1, processed: 0, retried: 1, dead: 0 });
    const early = await dispatchOutbox(client, async () => {});
    expect(early.claimed).toBe(0);
    await wait(1100);
    const second = await dispatchOutbox(client, async (event) => {
      attempted.push(event.eventId);
    });
    expect(second).toMatchObject({ claimed: 1, processed: 1 });
    expect(attempted[0]).toBe(attempted[1]);

    await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      enqueueOutboxEvent(tx, { workspaceId: "1", topic: "dead.me", payload: {} }),
    );
    const dead = await dispatchOutbox(
      client,
      async () => {
        throw new Error("always fails");
      },
      { maxAttempts: 1 },
    );
    expect(dead).toMatchObject({ dead: 1 });
    const stats = await outboxStats(client);
    expect(stats.dead).toBe(1);
    expect(stats.pending).toBe(0);
  });

  it("handles redelivery idempotently by event_id and skips locked rows for concurrent dispatchers", async () => {
    await resetOutbox();
    await withWorkspaceTransaction(client, { workspaceId: "1" }, async (tx) => {
      for (let index = 0; index < 4; index += 1) {
        await enqueueOutboxEvent(tx, { workspaceId: "1", topic: "batch", payload: { index } });
      }
    });
    const deliveries: string[] = [];
    const handled = new Map<string, number>();
    const handler = async (event: { eventId: string }) => {
      deliveries.push(event.eventId);
      if (handled.has(event.eventId)) return; // idempotent side effect
      await wait(60);
      handled.set(event.eventId, 1);
    };
    const reports = await Promise.all([
      dispatchOutbox(client, handler, { limit: 2 }),
      dispatchOutbox(client, handler, { limit: 2 }),
      dispatchOutbox(client, handler, { limit: 4 }),
    ]);
    expect(reports.reduce((sum, r) => sum + r.processed, 0)).toBe(4);
    expect(new Set(deliveries).size).toBe(4);
    expect(deliveries.length).toBe(4);
    expect(handled.size).toBe(4);
  });

  it("runs the real pg-boss worker, processes the outbox job, heartbeats and stops gracefully", async () => {
    await resetOutbox();
    await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      enqueueOutboxEvent(tx, { workspaceId: "1", topic: "worker.topic", payload: {} }),
    );
    const running = await startV3Worker({
      connectionString: testDb.url,
      workerId: "test-worker-1",
    });
    try {
      const heartbeat = await latestWorkerHeartbeat(client, "v3");
      expect(heartbeat).toMatchObject({ workerId: "test-worker-1" });
      expect(heartbeat?.ageSeconds ?? 999).toBeLessThan(5);

      const sent = await sendTypedJob(running.worker.boss, {
        definition: outboxDispatchJob,
        data: { limit: 10 },
        idempotencyKey: "outbox-dispatch-test-1",
      });
      expect(sent).toBeTruthy();
      const processed = await waitFor(async () => {
        const row = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
          tx.get<{ processed_at: Date | null }>(
            "SELECT processed_at FROM outbox_events WHERE topic = 'worker.topic' LIMIT 1",
          ),
        );
        return row?.processed_at ? row : null;
      });
      expect(processed.processed_at).not.toBeNull();

      await sendTypedJob(running.worker.boss, {
        definition: maintenanceJob,
        data: { target: "sessions" },
        idempotencyKey: "maintenance-sessions-test-1",
      });
      await waitFor(async () => {
        const row = await client.get<{ n: string }>(
          "SELECT count(*)::text AS n FROM pgboss.job WHERE name = 'maintenance' AND state = 'completed'",
        );
        return Number(row?.n ?? 0) > 0 ? row : null;
      });
    } finally {
      await running.close();
    }
  });
});
