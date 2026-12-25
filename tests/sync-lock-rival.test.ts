import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-lock-race-"));
process.env.PENNY_DATA_DIR = dir;

// `rival` takes its lock right after ours is written: the gap between the check and the insert.
const race = vi.hoisted(() => ({ rival: null as string | null }));
vi.mock("@/server/jobs/locks", async (original) => {
  const real = await original<typeof import("@/server/jobs/locks")>();
  return {
    ...real,
    acquireLock: (...args: Parameters<typeof real.acquireLock>) => {
      const taken = real.acquireLock(...args);
      if (race.rival) real.acquireLock(race.rival, "rival", 60);
      return taken;
    },
  };
});

let lock: typeof import("@/server/sync/lock");
let jobs: typeof import("@/server/jobs/locks");

beforeAll(async () => {
  (await import("@/server/db")).getDb();
  lock = await import("@/server/sync/lock");
  jobs = await import("@/server/jobs/locks");
});

afterAll(async () => {
  (await import("@/server/db")).closeDb();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

describe("sync lock races", () => {
  it("a full sync backs off when one connection started at the same moment", () => {
    race.rival = "sync:credential:5";
    expect(lock.tryAcquireSync("manual")).toBeNull();
    race.rival = null;
    expect(jobs.isLockHeld("sync")).toBe(false);
    jobs.releaseLock("sync:credential:5", "rival");
  });

  it("one connection backs off when a full sync started at the same moment", () => {
    race.rival = "sync";
    expect(lock.tryAcquireCredentialSync(6)).toBeNull();
    race.rival = null;
    expect(jobs.isLockHeld("sync:credential:6")).toBe(false);
    jobs.releaseLock("sync", "rival");
  });
});
