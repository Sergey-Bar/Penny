import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { runMigrations } from "@/server/db/migrate";

const MIGRATIONS = path.join(process.cwd(), "src/server/db/migrations");

/** Applies only the migrations a v1.4.0 install has, then lets the real runner upgrade it. */
function v14Database(): Database.Database {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  const files = fs
    .readdirSync(MIGRATIONS)
    .filter((file) => /^\d{3}_.*\.sql$/.test(file))
    .sort();
  for (const file of files) {
    if (Number(file.slice(0, 3)) > 111) break;
    db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
    db.prepare("INSERT OR IGNORE INTO _migrations (name) VALUES (?)").run(file);
  }
  return db;
}

describe("v1.4.0 → v2.0.0 upgrade", () => {
  it("keeps the data and adds the v2 schema in one migration run", () => {
    const db = v14Database();
    db.prepare("INSERT INTO settings (key, value) VALUES ('upgrade_probe', 'kept')").run();
    const categories = (db.prepare("SELECT COUNT(*) AS n FROM categories").get() as { n: number })
      .n;

    runMigrations(db);

    expect(db.prepare("SELECT value FROM settings WHERE key = 'upgrade_probe'").get()).toEqual({
      value: "kept",
    });
    expect((db.prepare("SELECT COUNT(*) AS n FROM categories").get() as { n: number }).n).toBe(
      categories,
    );

    const tables = new Set(
      (
        db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view')").all() as {
          name: string;
        }[]
      ).map((row) => row.name),
    );
    expect(tables.has("two_factor_challenges")).toBe(true);
    expect(tables.has("v_spend_rows")).toBe(true);
    expect(tables.has("v_income_rows")).toBe(true);

    const alertColumns = (
      db.prepare("PRAGMA table_info(price_alerts)").all() as { name: string }[]
    ).map((row) => row.name);
    expect(alertColumns).toContain("delivered_at");
    const userColumns = (
      db.prepare("PRAGMA table_info(app_users)").all() as { name: string }[]
    ).map((row) => row.name);
    expect(userColumns).toContain("totp_enabled");
    expect(userColumns).toContain("totp_recovery");

    expect(db.pragma("foreign_key_check")).toEqual([]);
    expect(db.pragma("quick_check", { simple: true })).toBe("ok");
    const applied = (
      db.prepare("SELECT name FROM _migrations ORDER BY name").all() as { name: string }[]
    ).map((row) => row.name);
    for (const file of [
      "112_price_alert_delivery.sql",
      "113_report_view.sql",
      "114_flow_trigger_fix.sql",
      "115_two_factor.sql",
    ]) {
      expect(applied).toContain(file);
    }
  });
});
