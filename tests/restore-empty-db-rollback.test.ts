import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Simulate a migrations-only live database where backupBeforeMigration returns null, so the
// fallback pre-restore snapshot is the only rollback source.
vi.mock("@/server/db/backup", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/backup")>();
  return { ...actual, backupBeforeMigration: vi.fn(() => null) };
});

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-empty-db-rollback-"));
process.env.PENNY_DATA_DIR = dir;

let backup: typeof import("@/server/lib/portable-backup");
let settings: typeof import("@/server/db/queries/settings");
let db: typeof import("@/server/db");

beforeAll(async () => {
  globalThis.__pennyDataKey = undefined;
  db = await import("@/server/db");
  settings = await import("@/server/db/queries/settings");
  backup = await import("@/server/lib/portable-backup");
});

afterAll(() => {
  db.closeDb();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

describe("restore with no pre-restore backup file", () => {
  it("rolls back from the fallback snapshot instead of deleting the live database", async () => {
    settings.setGlobalSetting("empty-db", "keep me");
    const { bytes } = backup.createBackup("correct horse battery");
    settings.setGlobalSetting("empty-db", "after backup");
    const payload = backup.readBackup(bytes, "correct horse battery");
    const editedDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-empty-edit-"));
    const file = path.join(editedDir, "x.db");
    fs.writeFileSync(file, Buffer.from(payload.database, "base64"));
    const Database = (await import("better-sqlite3")).default;
    const raw = new Database(file);
    if (payload.databaseEncrypted === true && payload.databaseKey) {
      raw.pragma(`key = "x'${Buffer.from(payload.databaseKey, "base64").toString("hex")}'"`);
    }
    raw.prepare("INSERT INTO _migrations (name) VALUES ('999_from_the_future.sql')").run();
    raw.close();
    payload.database = fs.readFileSync(file).toString("base64");
    fs.rmSync(editedDir, { recursive: true, force: true });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() =>
      backup.applyBackup(
        backup.encryptBackup(Buffer.from(JSON.stringify(payload)), "correct horse battery"),
        "correct horse battery",
      ),
    ).toThrow("corruptRestore");
    expect(fs.existsSync(path.join(dir, "penny.db"))).toBe(true);
    expect(settings.getGlobalSetting("empty-db")).toBe("after backup");
    vi.restoreAllMocks();
  });
});
