import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export const ROOT = path.resolve(__dirname, "..", "..");
export const MIGRATIONS = path.join(ROOT, "src", "server", "db", "migrations");

function initialize(db: Database.Database): void {
  db.pragma("foreign_keys = ON");
  for (const file of fs
    .readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b))) {
    db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
  }

  db.exec(`
    INSERT INTO profiles (id, workspace_id, name) VALUES (1, 1, 'Owner');
    INSERT INTO sync_runs (id, workspace_id, provider, started_at, status, scrape_from_date)
      VALUES (1, 1, 'hapoalim', '2026-01-01T00:00:00Z', 'completed', '2026-01-01');
    INSERT INTO accounts (id, workspace_id, provider, kind, number, label, currency)
      VALUES (1, 1, 'hapoalim', 'bank', '123', 'Checking', 'ILS');
    INSERT INTO transactions (
      id, workspace_id, account_number, date, processed_date, original_amount, original_currency,
      charged_amount, charged_currency, description, type, status, provider, sync_run_id,
      dedup_hash, kind, needs_review, is_excluded, account_id, category_id, category_reasons_json
    ) VALUES (
      1, 1, '123', '2026-01-02', '2026-01-03', -12.345, 'ILS',
      -12.345, 'ILS', 'Supermarket', 'normal', 'completed', 'hapoalim', 1,
      'h1', 'expense', 0, 0, 1, 1, '{"why":"weekly shop"}'
    );
    INSERT INTO account_balances (workspace_id, provider, account_number, balance, source, as_of)
      VALUES (1, 'hapoalim', '123', 12.345, 'sync', '2026-01-02');
    INSERT INTO settings (key, value) VALUES ('months_to_sync', '3');
  `);
}

export function buildSqliteFixture(): Database.Database {
  const db = new Database(":memory:");
  initialize(db);
  return db;
}

export function writeSqliteFixture(file: string): void {
  fs.rmSync(file, { force: true });
  const db = new Database(file);
  try {
    initialize(db);
  } finally {
    db.close();
  }
}
