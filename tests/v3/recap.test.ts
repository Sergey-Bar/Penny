import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  monthRecap,
  yearRecap,
  type MonthRecap,
  type RecapCategory,
  type RecapExpense,
  type RecapInput,
  type RecapRange,
  type YearRecap,
} from "@penny/core/recap";
import { budgetMonthByKey, budgetMonthRange, shiftBudgetMonthKey } from "@/lib/finance-period";
import {
  createPgClient,
  getRecap,
  runPostgresMigrations,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { buildSqliteFixture } from "./fixture";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

const pad = (n: number) => String(n).padStart(2, "0");
const TODAY = "2026-03-20";
const START_DAY = 10;

type Sqlite = ReturnType<typeof buildSqliteFixture>;
type Query = { today: string; month?: string; year?: string };

/** The exact data preparation the v2.2 `/api/recap` route uses, against the SQLite fixture. */
function legacyRecap(sqlite: Sqlite, query: Query): MonthRecap | YearRecap {
  const plan = sqlite
    .prepare(
      "SELECT value FROM workspace_settings WHERE workspace_id = 1 AND key = 'financial_plan'",
    )
    .get() as { value: string } | undefined;
  const startDay =
    Number((JSON.parse(plan?.value ?? "{}") as { monthStartDay?: number }).monthStartDay) ||
    START_DAY;
  const target = query.month ?? shiftBudgetMonthKey(budgetMonthRange(startDay, TODAY).key, -1);
  const keys = query.year
    ? Array.from({ length: 12 }, (_, i) => `${query.year}-${pad(i + 1)}`)
    : Array.from({ length: 25 }, (_, i) => shiftBudgetMonthKey(target, i - 24));
  const periods: Record<string, RecapRange> = {};
  for (const key of keys) {
    const range = budgetMonthByKey(startDay, key);
    periods[key] = { from: range.from, to: range.to };
  }
  const from = periods[keys[0]].from;
  const to = periods[keys[keys.length - 1]].to;
  const where = `t.workspace_id = ? AND t.date >= ? AND t.date <= ? AND t.status = 'completed' AND t.is_excluded = 0`;
  const expenses = sqlite
    .prepare(
      `SELECT substr(t.date, 1, 10) as date, -t.charged_amount as amount, COALESCE(c.parent_id, c.id) as categoryId, t.description
         FROM category_transactions t LEFT JOIN categories c ON c.id = t.category_id
        WHERE ${where} AND t.kind = 'expense'`,
    )
    .all(1, from, `${to}T23:59:59`) as RecapExpense[];
  const incomeRows = sqlite
    .prepare(
      `SELECT substr(t.date, 1, 10) as date, t.charged_amount as amount FROM transactions t WHERE ${where} AND t.kind = 'income'`,
    )
    .all(1, from, `${to}T23:59:59`) as { date: string; amount: number }[];
  const income: Record<string, number> = {};
  for (const key of keys) {
    const range = periods[key];
    let total = 0;
    for (const row of incomeRows)
      if (row.date >= range.from && row.date <= range.to) total += row.amount;
    if (total) income[key] = total;
  }
  const categories = sqlite
    .prepare("SELECT id, name, need_type as needType FROM categories WHERE workspace_id = 1")
    .all() as RecapCategory[];
  const topLevel = new Set(
    (
      sqlite
        .prepare("SELECT id FROM categories WHERE workspace_id = 1 AND parent_id IS NULL")
        .all() as { id: number }[]
    ).map((row) => row.id),
  );
  const budgetTotal = (
    sqlite
      .prepare(
        "SELECT category_id as categoryId, monthly_amount as amount FROM budgets WHERE workspace_id = 1",
      )
      .all() as {
      categoryId: number;
      amount: number;
    }[]
  )
    .filter((budget) => topLevel.has(budget.categoryId))
    .reduce((sum, budget) => sum + budget.amount, 0);
  const input: RecapInput = { expenses, income, categories, budgetTotal, today: TODAY, periods };
  return query.year ? yearRecap(Number(query.year), input) : monthRecap(target, input);
}

function seed(sqlite: Sqlite): void {
  sqlite.exec(`
    DELETE FROM transactions;
    UPDATE categories SET need_type = 'need' WHERE id = 1;
    UPDATE categories SET need_type = 'want' WHERE id = 2;
    INSERT INTO categories (workspace_id, parent_id, name, color, icon, kind, need_type)
      VALUES (1, 1, 'Recap child', '#123456', 'tag', 'expense', 'want');
    INSERT INTO workspace_settings (workspace_id, key, value)
      VALUES (1, 'financial_plan', '{"monthStartDay":${START_DAY}}');
    INSERT INTO budgets (workspace_id, category_id, monthly_amount) VALUES (1, 1, 2000);
    INSERT INTO budgets (workspace_id, category_id, monthly_amount)
      VALUES (1, (SELECT id FROM categories WHERE name = 'Recap child'), 500);
    INSERT INTO transactions (
      workspace_id, account_number, date, processed_date, original_amount, original_currency,
      charged_amount, charged_currency, description, type, status, provider, sync_run_id,
      dedup_hash, kind, needs_review, is_excluded, account_id, category_id
    ) VALUES
      (1, '123', '2026-01-15', '2026-01-15', -500, 'ILS', -500, 'ILS', 'January shop', 'normal', 'completed', 'hapoalim', 1, 'recap-1', 'expense', 0, 0, 1, 1),
      (1, '123', '2026-02-05', '2026-02-05', -300, 'ILS', -300, 'ILS', 'January late', 'normal', 'completed', 'hapoalim', 1, 'recap-2', 'expense', 0, 0, 1, 1),
      (1, '123', '2026-02-12', '2026-02-12', -200, 'ILS', -200, 'ILS', 'Concert', 'normal', 'completed', 'hapoalim', 1, 'recap-3', 'expense', 0, 0, 1, 2),
      (1, '123', '2026-02-20', '2026-02-20', -400, 'ILS', -400, 'ILS', 'February shop', 'normal', 'completed', 'hapoalim', 1, 'recap-4', 'expense', 0, 0, 1, 1),
      (1, '123', '2026-03-05', '2026-03-05', -100, 'ILS', -100, 'ILS', 'Another concert', 'normal', 'completed', 'hapoalim', 1, 'recap-5', 'expense', 0, 0, 1, 2),
      (1, '123', '2026-03-12', '2026-03-12', -150, 'ILS', -150, 'ILS', 'March shop', 'normal', 'completed', 'hapoalim', 1, 'recap-6', 'expense', 0, 0, 1, 1),
      (1, '123', '2026-02-01', '2026-02-01', -999, 'ILS', -999, 'ILS', 'Excluded', 'normal', 'completed', 'hapoalim', 1, 'recap-x', 'expense', 0, 1, 1, 1),
      (1, '123', '2026-02-25', '2026-02-25', 999, 'ILS', 999, 'ILS', 'Refund income', 'normal', 'completed', 'hapoalim', 1, 'recap-i1', 'income', 0, 0, 1, 2);
    INSERT INTO transactions (
      workspace_id, account_number, date, processed_date, original_amount, original_currency,
      charged_amount, charged_currency, description, type, status, provider, sync_run_id,
      dedup_hash, kind, needs_review, is_excluded, account_id, category_id
    ) VALUES
      (1, '123', '2026-01-20', '2026-01-20', 1000, 'ILS', 1000, 'ILS', 'Salary January', 'normal', 'completed', 'hapoalim', 1, 'recap-i2', 'income', 0, 0, 1, 2),
      (1, '123', '2026-02-15', '2026-02-15', 2000, 'ILS', 2000, 'ILS', 'Salary February', 'normal', 'completed', 'hapoalim', 1, 'recap-i3', 'income', 0, 0, 1, 2),
      (1, '123', '2026-03-15', '2026-03-15', 500, 'ILS', 500, 'ILS', 'Salary March', 'normal', 'completed', 'hapoalim', 1, 'recap-i4', 'income', 0, 0, 1, 2);
  `);
}

describe("v3 recap parity with the v2.2 SQLite query", () => {
  let postgres: TestPostgres;
  let dbName = "";
  let client: SqlClient;

  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_recap_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    const sqlite = buildSqliteFixture();
    try {
      seed(sqlite);
      await etlAll(client, sqlite, { source: "sqlite:recap-fixture" });
    } finally {
      sqlite.close();
    }
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
  });

  it("matches the legacy month recap, including the plan month start day", async () => {
    const sqlite = buildSqliteFixture();
    try {
      seed(sqlite);
      const expected = legacyRecap(sqlite, { today: TODAY, month: "2026-02" });
      const actual = await getRecap(client, "1", { today: TODAY, month: "2026-02" });
      expect(actual.mode).toBe("month");
      expect(actual.recap).toEqual(expected);
    } finally {
      sqlite.close();
    }
  });

  it("defaults to the last complete household month", async () => {
    const sqlite = buildSqliteFixture();
    try {
      seed(sqlite);
      const expected = legacyRecap(sqlite, { today: TODAY });
      const actual = await getRecap(client, "1", { today: TODAY });
      expect(actual).toEqual({ mode: "month", recap: expected });
    } finally {
      sqlite.close();
    }
  });

  it("matches the legacy yearly recap", async () => {
    const sqlite = buildSqliteFixture();
    try {
      seed(sqlite);
      const expected = legacyRecap(sqlite, { today: TODAY, year: "2026" });
      const actual = await getRecap(client, "1", { today: TODAY, year: "2026" });
      expect(actual.mode).toBe("year");
      expect(actual.recap).toEqual(expected);
    } finally {
      sqlite.close();
    }
  });

  it("returns an empty recap for a workspace with no rows", async () => {
    const actual = await getRecap(client, "2", { today: TODAY, month: "2026-02" });
    expect(actual).toEqual({
      mode: "month",
      recap: monthRecap("2026-02", {
        expenses: [],
        income: {},
        categories: [],
        budgetTotal: 0,
        today: TODAY,
        periods: {},
      }),
    });
  });
});
