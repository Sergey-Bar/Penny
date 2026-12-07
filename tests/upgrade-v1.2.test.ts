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
    const { getOnboardingProgress } = await import("@/server/db/queries/onboarding");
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
    expect(getOnboardingProgress(ws).currentStep).toBe("connect");
    expect(getOnboardingProgress(ws).statuses.connect).toBe("active");

    // The legacy global key belongs to the first workspace now; a second one starts fresh.
    const { createWorkspace } = await import("@/server/db/queries/workspaces");
    const second = createWorkspace("Second");
    expect(getOnboardingProgress(second.id).currentStep).toBe("welcome");

    // An existing workspace with money is never trapped in first-run onboarding.
    const third = createWorkspace("Existing money");
    insertCashExpense(third.id, -10, "existing data", "2026-11-01", null);
    expect(getOnboardingProgress(third.id).currentStep).toBe("done");
    expect(getOnboardingProgress(third.id).completedAt).toBeTruthy();

    // Old mid-flow steps map onto the new journey instead of restarting the person.
    setGlobalSetting("onboarding_step", "budgets");
    const fourth = createWorkspace("Old budgets step");
    expect(getOnboardingProgress(fourth.id).currentStep).toBe("essentials");
    setGlobalSetting("onboarding_step", "tour");
    const fifth = createWorkspace("Old tour step");
    expect(getOnboardingProgress(fifth.id).currentStep).toBe("done");
    expect(getOnboardingProgress(fifth.id).completedAt).toBeTruthy();

    // Re-running the app must not re-apply 110 or duplicate anything.
    runMigrations(db);
    expect((db.prepare("SELECT COUNT(*) AS n FROM _migrations").get() as { n: number }).n).toBe(
      (db.prepare("SELECT COUNT(DISTINCT name) AS n FROM _migrations").get() as { n: number }).n,
    );
    expect(getOnboardingProgress(ws).currentStep).toBe("connect");
  });
});
