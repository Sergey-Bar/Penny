import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { isSyncRunning, tryAcquireSync } from "@/server/sync/lock";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_sync_heartbeat");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

afterAll(async () => {
  delete process.env.PENNY_DATABASE_URL;
  await closeV3Databases();
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM runtime_locks");
});

afterEach(() => {
  vi.useRealTimers();
});

// A transient database error inside a timer must be swallowed, not turned into an uncaught
// exception that takes the whole process down mid-sync. A false answer means the lease was lost.
describe("sync heartbeat safety", () => {
  it("never throws from the heartbeat timer", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const lease = (await tryAcquireSync("manual", 300))!;
    await testDb.owner.query("ALTER TABLE runtime_locks RENAME TO runtime_locks_offline");
    try {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      await new Promise((resolve) => setTimeout(resolve, 200));
    } finally {
      await testDb.owner.query("ALTER TABLE runtime_locks_offline RENAME TO runtime_locks");
    }
    expect(await isSyncRunning()).toBe(true);
    await lease();
    expect(await isSyncRunning()).toBe(false);
  });

  it("logs a lost lease without taking the process down", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const lease = (await tryAcquireSync("manual", 300))!;
      await testDb.owner.query("DELETE FROM runtime_locks WHERE name = 'sync'");
      await vi.advanceTimersByTimeAsync(30_000);
      await vi.waitFor(() =>
        expect(logged).toHaveBeenCalledWith(expect.stringContaining("sync.lock_lost")),
      );
      await lease();
    } finally {
      logged.mockRestore();
    }
  });

  it("enforces a minimum lease so a tiny TTL cannot invite a second process", async () => {
    const lease = (await tryAcquireSync("manual", 1))!;
    const row = await testDb.owner.get<{ expires_at: Date }>(
      "SELECT expires_at FROM runtime_locks WHERE name = 'sync'",
    );
    // The minimum is one heartbeat interval plus room to retry.
    expect(row!.expires_at.getTime()).toBeGreaterThanOrEqual(Date.now() + 50_000);
    await lease();
  });
});
