import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export const ROOT = path.resolve(__dirname, "..", "..");
export const MIGRATIONS = path.join(ROOT, "src", "server", "db", "migrations");

export interface FixtureOptions {
  /** Stop after this numeric migration prefix: 127 is v2.0, 132 is v2.1/v2.2. */
  throughMigration?: number;
  /** Total transactions to seed. The first row keeps the golden values the ETL tests assert. */
  transactions?: number;
}

function migrationNumber(name: string): number {
  return Number(name.split("_")[0]);
}

function migrationFiles(throughMigration?: number): string[] {
  return fs
    .readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .filter((name) => throughMigration === undefined || migrationNumber(name) <= throughMigration)
    .sort((a, b) => a.localeCompare(b));
}

function initialize(db: Database.Database, options: FixtureOptions = {}): void {
  db.pragma("foreign_keys = ON");
  for (const file of migrationFiles(options.throughMigration)) {
    db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8").replace(/^\uFEFF/, ""));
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

  const total = Math.max(1, Math.floor(options.transactions ?? 1));
  if (total > 1) {
    const insert = db.prepare(
      `INSERT INTO transactions (
         workspace_id, account_number, date, processed_date, original_amount, original_currency,
         charged_amount, charged_currency, description, type, status, provider, sync_run_id,
         dedup_hash, kind, needs_review, is_excluded, account_id, category_id
       ) VALUES (1, '123', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'hapoalim', 1,
                 ?, 'expense', 0, 0, 1, 1)`,
    );
    db.transaction(() => {
      for (let index = 2; index <= total; index += 1) {
        const day = String((index % 28) + 1).padStart(2, "0");
        const amount = -(10_000 + (index % 1000)) / 100;
        insert.run(
          `2026-01-${day}`,
          `2026-01-${day}`,
          amount,
          amount,
          `Load ${index}`,
          `h${index}`,
        );
      }
    })();
  }
}

export function buildSqliteFixture(options: FixtureOptions = {}): Database.Database {
  const db = new Database(":memory:");
  initialize(db, options);
  return db;
}

export function openSqliteFixture(file: string, options: FixtureOptions = {}): Database.Database {
  fs.rmSync(file, { force: true });
  const db = new Database(file);
  initialize(db, options);
  return db;
}

export function writeSqliteFixture(file: string, options: FixtureOptions = {}): void {
  const db = openSqliteFixture(file, options);
  try {
    // Keep the fixture open long enough to be useful; callers that only need the file close it.
  } finally {
    db.close();
  }
}
