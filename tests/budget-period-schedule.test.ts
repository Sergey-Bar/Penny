import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import {
  ensureBudgetPeriodsAhead,
  getPeriodBudget,
  getStoredBudgetPeriod,
  setBudgetForPeriod,
  setBudgetLineGoal,
} from "@/server/db/queries/budget-periods";
import { budgetSchedulePeriod, type BudgetSchedule } from "@/lib/finance-period";

const weekly: BudgetSchedule = { kind: "weekly", anchorDay: 1, weekStart: 0 };
let pg: TestDatabase;
let categoryId: number;
let seq = 0;

beforeAll(async () => {
  pg = await createTestDatabase("penny_budget_schedule");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await pg.owner.query(
    "TRUNCATE budget_lines, budget_periods, budgets, transactions, sync_runs, categories, workspaces RESTART IDENTITY CASCADE",
  );
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Schedule', 'schedule')",
  );
  const cat = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES (1, 'Schedule Food', '#fff', 'expense') RETURNING id::int AS id`,
  );
  categoryId = cat!.id;
  await pg.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, 1, 'manual', 'completed', '2026-01-01', now())`,
  );
});

async function addIncome(amount: number, date: string) {
  seq += 1;
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type)
     VALUES (1, 'A1', $1::date, $1::date, $2, 'ILS', $2, 'ILS', 'Salary', 'normal',
             'completed', 'manual', 1, $3, 'income', 'income')`,
    [date, amount, `income-${seq}`],
  );
}

describe("budget periods follow the plan schedule", () => {
  it("creates weekly keys and computes Ready to Assign from income minus base", async () => {
    const range = budgetSchedulePeriod(weekly, "2026-05-13");
    await addIncome(1000, "2026-05-13");
    expect(await setBudgetForPeriod(pg.owner, 1, range, 1, categoryId, 100, weekly)).toBe(true);

    const { lines, view } = await getPeriodBudget(pg.owner, 1, range, 1, weekly);
    expect(range.key).toBe("W:2026-W19");
    expect(view.income).toBe(1000);
    expect(view.readyToAssign).toBe(900);
    expect(view.planned).toBe(100);
    expect(lines[0]).toMatchObject({ categoryId, base: 100, budget: 100 });
    expect(await getStoredBudgetPeriod(pg.owner, 1, range.key)).toEqual(range);
  });

  it("stores a sinking-fund goal on the period line", async () => {
    const range = budgetSchedulePeriod(weekly, "2026-05-13");
    await setBudgetForPeriod(pg.owner, 1, range, 1, categoryId, 100, weekly);
    expect(await setBudgetLineGoal(pg.owner, 1, range.key, categoryId, 900, "2027-01-01")).toBe(
      true,
    );
    expect((await getPeriodBudget(pg.owner, 1, range, 1, weekly)).lines[0]).toMatchObject({
      goalAmount: 900,
      goalDue: "2027-01-01",
    });
  });

  it("creates the period ahead without needing a calendar month", async () => {
    await ensureBudgetPeriodsAhead(pg.owner, 1, weekly, "2026-05-13", 2, 1);
    const keys = (
      await pg.owner.all<{ key: string }>(
        "SELECT period AS key FROM budget_periods WHERE workspace_id = 1 ORDER BY from_date",
      )
    ).map((row) => row.key);
    expect(keys).toEqual(["W:2026-W19", "W:2026-W20", "W:2026-W21"]);
  });

  it("keeps semi-monthly periods separate and carries a positive rollover", async () => {
    const schedule: BudgetSchedule = { kind: "semimonthly", anchorDay: 1, weekStart: 0 };
    const first = budgetSchedulePeriod(schedule, "2026-05-10");
    const second = budgetSchedulePeriod(schedule, "2026-05-20");
    await addIncome(500, "2026-05-10");
    await pg.owner.query(
      "INSERT INTO budgets (workspace_id, category_id, monthly_amount, rollover_rule) VALUES (1, $1, 100, 'positive')",
      [categoryId],
    );
    await setBudgetForPeriod(pg.owner, 1, first, 1, categoryId, 100, schedule);
    const next = await getPeriodBudget(pg.owner, 1, second, 1, schedule);

    expect(first.key).toBe("S:2026-05-A");
    expect(second.key).toBe("S:2026-05-B");
    expect(next.lines[0].carryIn).toBe(100);
    expect(next.view.planned).toBe(200);
  });
});
