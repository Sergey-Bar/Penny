import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

const MIGRATIONS = path.join(process.cwd(), "src/server/db/migrations");

function migratedDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-indexes-"));
  const db = new Database(path.join(dir, "penny.db"));
  db.pragma("foreign_keys = ON");
  for (const file of fs
    .readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort())
    db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
  return { db, dir };
}

describe("duplicate transaction indexes", () => {
  it(
    "keeps one workspace/account/date index and one workspace/date index",
    { timeout: 180_000 },
    () => {
      const { db, dir } = migratedDb();
      try {
        const names = (
          db
            .prepare(
              "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'transactions'",
            )
            .all() as { name: string }[]
        ).map((row) => row.name);
        expect(names).toContain("idx_transactions_ws_account_date");
        expect(names).toContain("idx_transactions_workspace_date");
        expect(names).toContain("idx_transactions_workspace_open");
        expect(names).not.toContain("idx_transactions_account_date");
        expect(names).not.toContain("idx_transactions_workspace");
      } finally {
        db.close();
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  );
});
