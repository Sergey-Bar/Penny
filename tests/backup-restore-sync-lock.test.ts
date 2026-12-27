import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

// A restore while a bank scrape runs would let the scrape write into the restored database.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-restore-lock-"));
process.env.PENNY_DATA_DIR = dir;

let restore: typeof import("@/app/api/backup/restore/route");
let lock: typeof import("@/server/sync/lock");
let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_restore_lock");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  (await import("@/server/db")).getDb();
  restore = await import("@/app/api/backup/restore/route");
  lock = await import("@/server/sync/lock");
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM runtime_locks");
});

afterAll(async () => {
  delete process.env.PENNY_DATABASE_URL;
  await closeV3Databases();
  await testDb?.close();
  await stopSharedPostgres();
  (await import("@/server/db")).closeDb();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

const restoreRequest = () => {
  const form = new FormData();
  form.set("file", new File([new Uint8Array([1, 2, 3])], "x.pennybak"));
  form.set("passphrase", "correct horse battery");
  return new Request("http://127.0.0.1:3000/api/backup/restore", { method: "POST", body: form });
};

describe("restore and the sync lock", () => {
  it("refuses with 409 syncRunning while a sync holds the lock", async () => {
    const release = await lock.tryAcquireSync("scheduled");
    expect(release).not.toBeNull();
    try {
      const res = await restore.POST(restoreRequest());
      expect(res.status).toBe(409);
      expect(((await res.json()) as { error: string }).error).toBe("syncRunning");
    } finally {
      await release?.();
    }
  });

  it("holds the lock only for the restore itself", async () => {
    const res = await restore.POST(restoreRequest());
    expect(res.status).toBe(400); // the junk file is refused for what it is
    expect(await lock.isSyncRunning()).toBe(false);
  });
});
