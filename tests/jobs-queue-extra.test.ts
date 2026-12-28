import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// L1: the durable job queue. Idempotency, lease expiry, retry backoff, dead letters and cancel are
// the difference between a sync that resumes and a sync that runs twice or vanishes.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-jobs-extra-"));

let queue: typeof import("@/server/jobs/queue");
let client: import("@penny/db").SqlClient;
let testDb: import("./v3/helpers/postgres").TestDatabase;

beforeAll(async () => {
  const { createTestDatabase } = await import("./v3/helpers/postgres");
  testDb = await createTestDatabase("penny_jobs_queue_extra");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const { requireV3Database } = await import("@/server/v3/db");
  client = requireV3Database();
  queue = await import("@/server/jobs/queue");
});

afterAll(async () => {
  const { closeV3Databases } = await import("@/server/v3/db");
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  const { stopSharedPostgres } = await import("./v3/helpers/postgres");
  await stopSharedPostgres();
});

beforeEach(async () => {
  await client.query("DELETE FROM job_attempts");
  await client.query("DELETE FROM jobs");
});

describe("job queue", () => {
  it("enqueues once per idempotency key and reads it back", async () => {
    const first = await queue.enqueueJob(client, {
      type: "repair.data",
      idempotencyKey: "repair-1",
      payload: { scope: "x" },
    });
    const second = await queue.enqueueJob(client, {
      type: "repair.data",
      idempotencyKey: "repair-1",
    });
    expect(first.created).toBe(true);
    expect(second).toEqual({ id: first.id, created: false });

    const job = await queue.getJob(client, first.id);
    expect(job).toMatchObject({ type: "repair.data", lane: "critical", status: "queued" });
  });

  it("claims the next critical job, heartbeats, saves state and completes", async () => {
    const { id } = await queue.enqueueJob(client, { type: "integrity.check", payload: {} });
    const claimed = await queue.claimNextJob(client, "critical", "worker-a");
    expect(claimed?.id).toBe(id);
    expect(claimed?.attempts).toBe(1);

    expect(await queue.heartbeatJob(client, id, "worker-a")).toBe(true);
    expect(await queue.heartbeatJob(client, id, "wrong-owner")).toBe(false);
    await queue.saveJobState(client, id, { step: 2 });
    expect(JSON.parse((await queue.getJob(client, id))?.state_json ?? "{}")).toEqual({ step: 2 });

    await queue.completeJob(client, id, "worker-a");
    expect((await queue.getJob(client, id))?.status).toBe("succeeded");
  });

  it("returns a dead letter after the attempt cap, then retries or cancels it", async () => {
    const { id } = await queue.enqueueJob(client, { type: "repair.data", maxAttempts: 1 });
    await queue.claimNextJob(client, "critical", "worker-b");

    expect(
      await queue.failJob(client, {
        id,
        owner: "worker-b",
        errorCode: "boom",
        error: "nope",
        retryDelaysMs: [0],
        maxAttempts: 1,
      }),
    ).toBe("dead");
    expect((await queue.getJob(client, id))?.status).toBe("dead");
    expect((await queue.listDeadLetters(client)).some((job) => job.id === id)).toBe(true);
    expect((await queue.queueStats(client)).deadLetters).toBeGreaterThan(0);

    expect(await queue.retryDeadJob(client, id)).toBe(true);
    expect((await queue.getJob(client, id))?.status).toBe("queued");
    expect(await queue.cancelJob(client, id)).toBe(true);
    expect((await queue.getJob(client, id))?.status).toBe("cancelled");
  });

  it("requeues a job with an expired lease and releases a held one", async () => {
    const { id } = await queue.enqueueJob(client, { type: "repair.data" });
    await queue.claimNextJob(client, "critical", "worker-c");
    await client.query("UPDATE jobs SET lease_expires_at = '2000-01-01 00:00:00' WHERE id = $1", [
      id,
    ]);
    expect(await queue.requeueExpiredLeases(client)).toBeGreaterThanOrEqual(1);
    expect((await queue.getJob(client, id))?.status).toBe("queued");

    const claimed = await queue.claimSpecificJob(client, id, "inline");
    expect(claimed?.lease_owner).toBe("inline");
    await queue.releaseJobLease(client, id, "inline");
    expect((await queue.getJob(client, id))?.status).toBe("queued");
  });

  it("claims a specific job only while it is queued and reports queue stats", async () => {
    const { id } = await queue.enqueueJob(client, { type: "folder.scan", lane: "maintenance" });
    const claimed = await queue.claimSpecificJob(client, id, "inline");
    expect(claimed?.id).toBe(id);
    expect(await queue.claimSpecificJob(client, id, "other")).toBeNull();

    const stats = await queue.queueStats(client);
    expect(stats.byLane.maintenance).toBe(1);
    expect(stats.byStatus.leased).toBe(1);
    expect(stats.deadLetters).toBe(0);
  });

  it("reconciles orphaned attempts left by a restart", async () => {
    const { id } = await queue.enqueueJob(client, { type: "repair.data" });
    await queue.claimNextJob(client, "critical", "worker-d");
    expect(await queue.reconcileOrphanAttempts(client)).toBeGreaterThanOrEqual(1);
    expect(await queue.getJob(client, id)).not.toBeNull();
  });
});
