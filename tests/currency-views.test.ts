import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

const MIGRATIONS = path.join(process.cwd(), "src/server/db/migrations");

function applyMigrations(db: Database.Database, upTo = "999") {
  for (const file of fs
    .readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql") && name <= upTo)
    .sort())
    db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
}

function migratedDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-currency-views-"));
  const db = new Database(path.join(dir, "penny.db"));
  db.pragma("foreign_keys = ON");
  applyMigrations(db);
  db.prepare(
    "INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date) VALUES (1, 'file', '2026-11-01', 'completed', '2026-11-01')",
  ).run();
  return { db, dir };
}

function insert(
  db: Database.Database,
  hash: string,
  chargedCurrency: string | null,
  originalCurrency: string,
  amount: number,
) {
  db.prepare(
    `INSERT INTO transactions (
       workspace_id, account_number, date, processed_date, original_amount, original_currency,
       charged_amount, charged_currency, description, type, status, provider, sync_run_id,
       dedup_hash, kind, flow_type
     ) VALUES (1, 'acc', '2026-11-01', '2026-11-01', ?, ?, ?, ?, 'x', 'normal', 'completed',
       'file', 1, ?, 'expense', 'expense')`,
  ).run(amount, originalCurrency, amount, chargedCurrency, hash);
}

describe("currency-guarded spending views", () => {
  it("leaves legacy non-ILS charged amounts out of spend and cash totals", () => {
    const { db, dir } = migratedDb();
    try {
      insert(db, "ils", "ILS", "ILS", -10);
      insert(db, "ils-null", null, "ILS", -20);
      insert(db, "usd", "USD", "USD", -100);
      insert(db, "usd-null", null, "USD", -50);

      const spend = db.prepare("SELECT spend FROM v_spend_rows ORDER BY transaction_id").all();
      expect(spend).toEqual([{ spend: 10 }, { spend: 20 }]);

      const cash = db
        .prepare("SELECT cash_amount AS amount FROM v_cash_rows ORDER BY transaction_id")
        .all();
      expect(cash).toEqual([{ amount: -10 }, { amount: -20 }]);
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps the guarded views when 108 runs after 062 and 101", { timeout: 180_000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-currency-views-order-"));
    const db = new Database(path.join(dir, "penny.db"));
    try {
      applyMigrations(db, "107");
      db.exec(fs.readFileSync(path.join(MIGRATIONS, "108_currency_views.sql"), "utf8"));
      db.exec(fs.readFileSync(path.join(MIGRATIONS, "113_report_view.sql"), "utf8"));
      db.exec(fs.readFileSync(path.join(MIGRATIONS, "114_flow_trigger_fix.sql"), "utf8"));

      const ordered = db
        .prepare(
          "SELECT name, sql FROM sqlite_master WHERE type = 'view' AND name IN ('v_spend_rows','v_cash_rows') ORDER BY name",
        )
        .all();

      const freshDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-currency-views-fresh-"));
      const fresh = new Database(path.join(freshDir, "penny.db"));
      try {
        applyMigrations(fresh);
        const expected = fresh
          .prepare(
            "SELECT name, sql FROM sqlite_master WHERE type = 'view' AND name IN ('v_spend_rows','v_cash_rows') ORDER BY name",
          )
          .all();
        expect(ordered).toEqual(expected);
      } finally {
        fresh.close();
        fs.rmSync(freshDir, { recursive: true, force: true });
      }
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
