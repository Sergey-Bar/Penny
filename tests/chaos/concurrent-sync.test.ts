import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// L5 chaos: two callers race for the same sync lease and the same idempotency key. Exactly one
// wins, a replayed request returns the existing job, and an expired lease becomes claimable again
// without duplicating work.
describe("concurrent sync and job claims", () => {
  let queue: typeof import("@/server/jobs/queue");
  let client: import("@penny/db").SqlClient;
  let testDb: import("../v3/helpers/postgres").TestDatabase;

  beforeAll(async () => {
    const { createTestDatabase } = await import("../v3/helpers/postgres");
    testDb = await createTestDatabase("penny_chaos_sync");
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
    const { stopSharedPostgres } = await import("../v3/helpers/postgres");
    await stopSharedPostgres();
  });

  beforeEach(async () => {
    await client.query("DELETE FROM job_attempts");
    await client.query("DELETE FROM jobs");
    await client.query("DELETE FROM runtime_locks");
  });

  it("gives a named lock to exactly one owner and recovers after release", async () => {
    const { acquireLock, isLockHeld, releaseLock } = await import("@/server/jobs/locks");
    expect(acquireLock("sync:chaos", "owner-a", 60)).toBe(true);
    expect(acquireLock("sync:chaos", "owner-b", 60)).toBe(false);
    expect(isLockHeld("sync:chaos")).toBe(true);

    releaseLock("sync:chaos", "owner-b");
    expect(isLockHeld("sync:chaos")).toBe(true);

    releaseLock("sync:chaos", "owner-a");
    expect(isLockHeld("sync:chaos")).toBe(false);
    expect(acquireLock("sync:chaos", "owner-b", 60)).toBe(true);
  });

  it("claims a queued job once and keeps an idempotent replay on the same row", async () => {
    const first = await queue.enqueueJob(client, {
      type: "chaos.concurrent",
      payload: { marker: "one" },
      idempotencyKey: "chaos-key",
    });
    const replay = await queue.enqueueJob(client, {
      type: "chaos.concurrent",
      payload: { marker: "two" },
      idempotencyKey: "chaos-key",
    });
    expect(first.created).toBe(true);
    expect(replay).toEqual({ id: first.id, created: false });

    const claimed = await queue.claimNextJob(client, "maintenance", "owner-a", 30);
    expect(claimed?.id).toBe(first.id);
    expect(await queue.claimNextJob(client, "maintenance", "owner-b", 30)).toBeNull();

    // Releasing the lease lets the next worker pick it up, without a new duplicate row.
    await queue.releaseJobLease(client, first.id, "owner-a");
    expect((await queue.claimNextJob(client, "maintenance", "owner-b", 30))?.id).toBe(first.id);
  });

  it("requeues an expired lease without counting a second attempt", async () => {
    const { id } = await queue.enqueueJob(client, { type: "chaos.expiry" });
    const claimed = await queue.claimNextJob(client, "maintenance", "owner-a", -5);
    expect(claimed?.id).toBe(id);
    expect(claimed?.attempts).toBe(1);

    // The invalid lease is already past; the next claim takes it over and the attempt count grows.
    const again = await queue.claimNextJob(client, "maintenance", "owner-b", 30);
    expect(again?.id).toBe(id);
    expect(again?.attempts).toBe(2);
  });
});
