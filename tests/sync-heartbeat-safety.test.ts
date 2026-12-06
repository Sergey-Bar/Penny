import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A transient database error inside a timer must be swallowed, not turned into an uncaught
// exception that takes the whole process down mid-sync. A false answer means the lease was lost.
const heartbeat = vi.hoisted(() => ({ mode: "throw" as "throw" | "lost" }));

vi.mock("@/server/jobs/locks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/jobs/locks")>();
  return {
    ...actual,
    heartbeatLock: vi.fn(() => {
      if (heartbeat.mode === "throw") throw new Error("database is locked");
      return false;
    }),
  };
});

import { getDb } from "@/server/db";
import { isSyncRunning, tryAcquireSync } from "@/server/sync/lock";
import { sqlTime } from "@/server/jobs/locks";

beforeEach(() => {
  getDb()
    .prepare("DELETE FROM runtime_locks WHERE name = 'sync' OR name LIKE 'sync:credential:%'")
    .run();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("sync heartbeat safety", () => {
  it("never throws from the heartbeat timer", () => {
    heartbeat.mode = "throw";
    vi.useFakeTimers();
    const lease = tryAcquireSync("manual", 300)!;
    expect(() => vi.advanceTimersByTime(2 * 60_000)).not.toThrow();
    expect(isSyncRunning()).toBe(true);
    lease();
    expect(isSyncRunning()).toBe(false);
  });

  it("logs a lost lease without taking the process down", () => {
    heartbeat.mode = "lost";
    vi.useFakeTimers();
    const lease = tryAcquireSync("manual", 300)!;
    expect(() => vi.advanceTimersByTime(30_000)).not.toThrow();
    lease();
  });

  it("enforces a minimum lease so a tiny TTL cannot invite a second process", () => {
    const lease = tryAcquireSync("manual", 1)!;
    const row = getDb()
      .prepare("SELECT expires_at FROM runtime_locks WHERE name = 'sync'")
      .get() as { expires_at: string };
    // The minimum is one heartbeat interval plus room to retry.
    expect(row.expires_at >= sqlTime(Date.now() + 50_000)).toBe(true);
    lease();
  });
});
