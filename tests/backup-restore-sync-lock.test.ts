import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// A restore while a bank scrape runs would let the scrape write into the restored database.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-restore-lock-"));
process.env.PENNY_DATA_DIR = dir;

let restore: typeof import("@/app/api/backup/restore/route");
let lock: typeof import("@/server/sync/lock");

beforeAll(async () => {
  (await import("@/server/db")).getDb();
  restore = await import("@/app/api/backup/restore/route");
  lock = await import("@/server/sync/lock");
});

afterAll(async () => {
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
    const release = lock.tryAcquireSync("scheduled")!;
    try {
      const res = await restore.POST(restoreRequest());
      expect(res.status).toBe(409);
      expect(((await res.json()) as { error: string }).error).toBe("syncRunning");
    } finally {
      release();
    }
  });

  it("holds the lock only for the restore itself", async () => {
    const res = await restore.POST(restoreRequest());
    expect(res.status).toBe(400); // the junk file is refused for what it is
    expect(lock.isSyncRunning()).toBe(false);
  });

  it("returns 500 restoreFailed for an unexpected filesystem error", async () => {
    const backup = await import("@/server/lib/portable-backup");
    const { bytes } = backup.createBackup("correct horse battery");
    const payload = backup.readBackup(bytes, "correct horse battery");
    payload.files = { "receipts/x.txt": Buffer.from("x").toString("base64") };
    const crafted = backup.encryptBackup(
      Buffer.from(JSON.stringify(payload)),
      "correct horse battery",
    );
    const blocked = path.join(dir, "receipts");
    fs.writeFileSync(blocked, "a file where the receipts folder should be");
    try {
      const form = new FormData();
      form.set("file", new File([new Uint8Array(crafted)], "x.pennybak"));
      form.set("passphrase", "correct horse battery");
      const res = await restore.POST(
        new Request("http://127.0.0.1:3000/api/backup/restore", {
          method: "POST",
          body: form,
        }),
      );
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: "restoreFailed" });
    } finally {
      fs.rmSync(blocked, { force: true });
    }
  });
});
