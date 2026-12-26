import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Simulates a v1.1.3 database (everything except migration 110) and upgrades it in place.
// The only schema change in v1.2.0 is 110_onboarding_progress, so removing that table and its
// migration row reproduces the previous release exactly.
let db: ReturnType<typeof import("@/server/db").getDb>;
let ws: number;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-upgrade-v12-"));
  db = (await import("@/server/db")).getDb();
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db);

  db.exec("DROP TABLE onboarding_events; DROP TABLE onboarding_progress;");
  db.prepare("DELETE FROM _migrations WHERE name = '110_onboarding_progress.sql'").run();
  ws = (db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number }).id;
});

describe("v1.1.3 -> v1.2.0 upgrade", () => {
  it("keeps money data and applies the onboarding migration once", async () => {
    const { setGlobalSetting } = await import("@/server/db/queries/settings");
    const { insertCashExpense } = await import("@/server/db/queries/transactions");
    const { savePlan, getPlan } = await import("@/server/db/queries/plan");
    const { runMigrations } = await import("@/server/db/migrate");

    setGlobalSetting("onboarding_step", "connect");
    insertCashExpense(ws, -123.45, "upgrade fixture", "2026-12-01", null);
    savePlan(ws, { ...getPlan(ws), monthStartDay: 10 });
    const before = {
      transactions: (db.prepare("SELECT COUNT(*) AS n FROM transactions").get() as { n: number }).n,
      plan: getPlan(ws).monthStartDay,
    };

    runMigrations(db);

    const backups = fs.existsSync(path.join(process.env.PENNY_DATA_DIR!, "backups"))
      ? fs.readdirSync(path.join(process.env.PENNY_DATA_DIR!, "backups"))
      : [];
    expect(backups.some((file) => file.endsWith("-migration.db"))).toBe(true);

    expect(
      (
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM _migrations WHERE name = '110_onboarding_progress.sql'",
          )
          .get() as { n: number }
      ).n,
    ).toBe(1);
    expect((db.prepare("SELECT COUNT(*) AS n FROM transactions").get() as { n: number }).n).toBe(
      before.transactions,
    );
    expect(getPlan(ws).monthStartDay).toBe(10);
    expect(db.pragma("foreign_key_check")).toEqual([]);
    // The SQLite rollback schema still has the onboarding tables; the PostgreSQL runtime owns
    // the live progress now (see tests/v3/setup-onboarding.test.ts).
    expect(
      db
        .prepare(
          "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'onboarding_progress'",
        )
        .get(),
    ).toBeTruthy();

    // Re-running the app must not re-apply 110 or duplicate anything.
    runMigrations(db);
    expect((db.prepare("SELECT COUNT(*) AS n FROM _migrations").get() as { n: number }).n).toBe(
      (db.prepare("SELECT COUNT(DISTINCT name) AS n FROM _migrations").get() as { n: number }).n,
    );
  });
});
