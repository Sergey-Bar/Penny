import { describe, it, expect, beforeAll } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";

let db: ReturnType<typeof import("@/server/db/index").getDb>;
let backup: typeof import("@/server/db/backup");

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-backup-"));
  db = (await import("@/server/db/index")).getDb();
  backup = await import("@/server/db/backup");
});

describe("backupBeforeMigration", () => {
  it("copies the database once it holds real tables", () => {
    const file = backup.backupBeforeMigration(db, "test");
    expect(file).toBeTruthy();
    expect(fs.existsSync(file!)).toBe(true);
    expect(fs.statSync(file!).size).toBeGreaterThan(0);
    if (process.platform !== "win32") expect(fs.statSync(file!).mode & 0o777).toBe(0o600);
  });

  it("keeps only the newest five copies", async () => {
    for (let i = 0; i < 7; i++) {
      // Distinct timestamps, so each copy gets its own name.
      await new Promise((r) => setTimeout(r, 5));
      backup.backupBeforeMigration(db, "test");
    }
    const copies = fs.readdirSync(backup.backupDir()).filter((f) => f.endsWith(".db"));
    expect(copies.length).toBe(5);
  });
});

describe("portable backup temporary files", () => {
  it("stay in the data folder instead of the shared OS temp folder", () => {
    const source = fs.readFileSync("src/server/lib/portable-backup.ts", "utf8");
    expect(source).not.toContain("os.tmpdir");
    expect(source).toContain('path.join(dataDir(), "tmp")');
  });
});

describe("CLI backup temporary files", () => {
  it("stages the snapshot in data/backups with owner-only permissions", () => {
    const source = fs.readFileSync("scripts/backup.mjs", "utf8");
    expect(source).not.toContain("node:os");
    expect(source).not.toContain("os.tmpdir");
    expect(source).toContain('path.join(dataDir, "backups")');
    expect(source).toContain("fs.chmodSync(snapshot, 0o600)");
    expect(source).toContain("fs.writeFileSync(target, file, { mode: 0o600 })");
  });
});
