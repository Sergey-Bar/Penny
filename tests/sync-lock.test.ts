import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import {
  isSyncRunning,
  SyncBusyError,
  tryAcquireCredentialSync,
  tryAcquireSync,
} from "@/server/sync/lock";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;

async function lockRow(name: string) {
  return testDb.owner.get<{ owner: string; expires_at: Date; heartbeat_at: Date }>(
    "SELECT owner, expires_at, heartbeat_at FROM runtime_locks WHERE name = $1",
    [name],
  );
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_sync_lock");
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
  await testDb.owner.query(
    "DELETE FROM runtime_locks WHERE name = 'sync' OR name LIKE 'sync:credential:%'",
  );
});

afterEach(() => {
  vi.useRealTimers();
});

describe("sync lock", () => {
  it("renews its own lease for a long scrape without the caller", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const lease = (await tryAcquireSync("manual", 60))!;
    const soon = new Date(Date.now() + 5_000);
    await testDb.owner.query(
      "UPDATE runtime_locks SET expires_at = $1, heartbeat_at = now() WHERE name = 'sync'",
      [soon],
    );
    await vi.advanceTimersByTimeAsync(30_000);
    await vi.waitFor(async () => {
      const row = await lockRow("sync");
      expect(row!.expires_at.getTime()).toBeGreaterThan(soon.getTime());
    });
    expect(await isSyncRunning()).toBe(true);
    await lease();
    expect(await isSyncRunning()).toBe(false);
  });

  it("lets one run hold the lock and refuses the second", async () => {
    const release = await tryAcquireSync("manual");
    expect(release).not.toBeNull();
    expect(await isSyncRunning()).toBe(true);
    expect(await tryAcquireSync("scheduled")).toBeNull();
    await release?.();
    expect(await isSyncRunning()).toBe(false);
    expect(await tryAcquireSync("scheduled")).not.toBeNull();
  });

  it("releases only once, and never releases a newer lock", async () => {
    const first = (await tryAcquireSync("manual"))!;
    await first();
    await first();
    const second = (await tryAcquireSync("manual"))!;
    await first();
    expect(await isSyncRunning()).toBe(true);
    await second();
    expect(await isSyncRunning()).toBe(false);
  });

  it("takes over an expired lock", async () => {
    await testDb.owner.query(
      `INSERT INTO runtime_locks (name, owner, acquired_at, heartbeat_at, expires_at)
       VALUES ('sync', 'dead-process',
               now() - interval '10 minutes', now() - interval '10 minutes',
               now() - interval '5 minutes')`,
    );
    expect(await isSyncRunning()).toBe(false);
    const lease = await tryAcquireSync("manual");
    expect(lease).not.toBeNull();
    await lease?.();
  });

  it("survives a six-minute scrape and refuses a second process", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const lease = (await tryAcquireSync("manual"))!;
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    await vi.waitFor(async () => {
      const row = await lockRow("sync");
      expect(row!.expires_at.getTime()).toBeGreaterThan(Date.now());
    });
    expect(await isSyncRunning()).toBe(true);
    expect(await tryAcquireSync("manual")).toBeNull();
    await lease();
    expect(await isSyncRunning()).toBe(false);
  });

  it("reports a live lease and heartbeats it", async () => {
    const lease = (await tryAcquireSync("manual", 60))!;
    expect(await lease.heartbeat()).toBe(true);
    const row = await lockRow("sync");
    expect(row!.expires_at.getTime()).toBeGreaterThanOrEqual(Date.now() + 30_000);
    await lease();
  });

  it("never lets a zero or fractional TTL shorten the lease", async () => {
    const zero = (await tryAcquireSync("manual", 0))!;
    let row = await lockRow("sync");
    expect(row!.expires_at.getTime()).toBeGreaterThanOrEqual(Date.now() + 50_000);
    await zero();

    const fractional = (await tryAcquireCredentialSync(8, "manual", 0.9))!;
    row = await lockRow("sync:credential:8");
    expect(row!.expires_at.getTime()).toBeGreaterThanOrEqual(Date.now() + 50_000);
    await fractional();
  });

  it("carries a recognisable name for callers that cannot import the class", () => {
    expect(new SyncBusyError().name).toBe("SyncBusyError");
  });

  it("allows different credentials to sync in parallel while blocking duplicates and full syncs", async () => {
    const r1 = await tryAcquireCredentialSync(1);
    const r2 = await tryAcquireCredentialSync(2);
    expect(r1).not.toBeNull();
    expect(r2).not.toBeNull();
    expect(await tryAcquireCredentialSync(1)).toBeNull();
    expect(await tryAcquireSync("manual")).toBeNull();
    expect(await isSyncRunning()).toBe(true);
    await r1?.();
    expect(await isSyncRunning()).toBe(true);
    await r2?.();
    expect(await isSyncRunning()).toBe(false);
    const full = await tryAcquireSync("manual");
    expect(full).not.toBeNull();
    expect(await tryAcquireCredentialSync(3)).toBeNull();
    await full?.();
  });

  it("heartbeats and releases a credential lease once", async () => {
    const lease = (await tryAcquireCredentialSync(7, "manual", 60))!;
    expect(await lease.heartbeat()).toBe(true);
    const row = await lockRow("sync:credential:7");
    expect(row!.expires_at.getTime()).toBeGreaterThanOrEqual(Date.now() + 30_000);
    await lease();
    await lease();
    expect(await isSyncRunning()).toBe(false);
  });
});
