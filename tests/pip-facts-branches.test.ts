import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

const clock = vi.hoisted(() => ({ today: "2026-06-15" }));
vi.mock("@/server/lib/date-utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/date-utils")>();
  return { ...actual, israelToday: () => clock.today };
});

let pg: TestDatabase;
let facts: typeof import("@/server/pip/facts");
let ws = 0;
let emptyWs = 0;
let incomeWs = 0;
let categoryId = 0;
let runId = 0;
let seq = 0;

async function addWorkspace(name: string, slug: string): Promise<number> {
  const row = await pg.owner.get<{ id: number }>(
    "INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::int AS id",
    [name, slug],
  );
  return row!.id;
}

async function addCategory(workspace: number, name: string, kind: "expense" | "income") {
  const row = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, kind, color, icon)
     VALUES ($1, $2, $3, '#81B482', 'cart') RETURNING id::int AS id`,
    [workspace, name, kind],
  );
  return row!.id;
}

async function addTxn(input: {
  workspace?: number;
  date?: string;
  description: string;
  amount: number;
  kind?: "expense" | "income" | "transfer";
  category?: number | null;
  provider?: string;
  account?: string;
  installmentTotal?: number | null;
}) {
  const row = await pg.owner.get<{ id: number }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, category_id, installment_number, installment_total, flow_type)
     VALUES ($1, $2, $3, $3, $4, 'ILS', $4, 'ILS', $5, 'normal', 'completed', $6, $7,
             $8, $9, $10, NULL, $11, $12)
     RETURNING id::int AS id`,
    [
      input.workspace ?? ws,
      input.account ?? "1234",
      input.date ?? clock.today,
      input.amount,
      input.description,
      input.provider ?? "leumi",
      runId,
      `pip-branches-${seq++}`,
      input.kind ?? "expense",
      input.category ?? null,
      input.installmentTotal ?? null,
      input.kind === "income" ? "income" : "expense",
    ],
  );
  return row!.id;
}

async function addAsset(input: {
  name: string;
  type: string;
  symbol?: string | null;
  manualValue?: number | null;
  costBasis?: number | null;
  liquid?: boolean;
  isLiability?: boolean;
  feeDeposit?: number | null;
  feeBalance?: number | null;
  monthlyDeposit?: number | null;
}) {
  await pg.owner.query(
    `INSERT INTO assets
       (workspace_id, name, type, currency, symbol, quantity, manual_value, cost_basis,
        liquid, is_liability, fee_deposit, fee_balance, monthly_deposit)
     VALUES ($1, $2, $3, 'ILS', $4, NULL, $5, $6, $7, $8, $9, $10, $11)`,
    [
      ws,
      input.name,
      input.type,
      input.symbol ?? "SYM",
      input.manualValue ?? null,
      input.costBasis ?? null,
      input.liquid !== false,
      input.isLiability === true,
      input.feeDeposit ?? null,
      input.feeBalance ?? null,
      input.monthlyDeposit ?? null,
    ],
  );
}

async function setPlan(workspace: number, monthStartDay: number) {
  await pg.owner.query(
    `INSERT INTO workspace_settings (workspace_id, key, value)
     VALUES ($1, 'financial_plan', $2)
     ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [workspace, JSON.stringify({ monthStartDay, homeStyle: "companion" })],
  );
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_pip_branches");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  facts = await import("@/server/pip/facts");

  ws = await addWorkspace("Pip Fact Branches", "pip-fact-branches");
  emptyWs = await addWorkspace("Pip Fact Empty", "pip-fact-empty");
  incomeWs = await addWorkspace("Pip Fact Income", "pip-fact-income");

  clock.today = "2026-06-15";
  const run = await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
     VALUES ($1, 'leumi', $2, $2, 'completed', '2026-06-01') RETURNING id::int AS id`,
    [ws, clock.today],
  );
  runId = run!.id;

  categoryId = await addCategory(ws, "Zero Sum", "expense");
  await addTxn({ description: "Zero purchase", amount: -100, category: categoryId });
  await addTxn({ description: "Zero refund", amount: 100, category: categoryId });

  const spendCategory = await addCategory(ws, "Spend", "expense");
  const noSpendCategory = await addCategory(ws, "No Spend", "expense");
  const zeroBudgetCategory = await addCategory(ws, "Zero Budget", "expense");
  const incomeCategory = await addCategory(ws, "Income Category", "income");
  await addTxn({ description: "Spend", amount: -100, category: spendCategory });
  await addTxn({ description: "BrandNew", amount: -600, account: "7777" });

  for (const [category, amount] of [
    [spendCategory, 1000],
    [noSpendCategory, 500],
    [zeroBudgetCategory, 0],
    [incomeCategory, 100],
  ] as const) {
    await pg.owner.query(
      "INSERT INTO budgets (workspace_id, category_id, monthly_amount) VALUES ($1, $2, $3)",
      [ws, category, amount],
    );
  }

  await pg.owner.query(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at)
     VALUES ($1, 'leumi', '1234', 5000, $2)`,
    [ws, `${clock.today} 06:00:00`],
  );

  await addAsset({ name: "Cost only", type: "stock", symbol: "COST", costBasis: 100 });
  await addAsset({ name: "No value", type: "other", symbol: "EMPTY" });
  await addAsset({
    name: "Fee deposit",
    type: "fund",
    manualValue: 1000,
    feeDeposit: 1,
    liquid: false,
  });
  await addAsset({
    name: "Fee null",
    type: "pension",
    symbol: "FNULL",
    costBasis: 200,
    liquid: false,
  });

  await pg.owner.query(
    `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
     VALUES ($1, 'merchant', 'contains', 'NoCat', NULL, 'income')`,
    [ws],
  );
  await pg.owner.query(
    `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
     VALUES ($1, 'merchant', 'contains', 'NoKind', $2, NULL)`,
    [ws, spendCategory],
  );

  await setPlan(ws, 15);

  const incomeRun = await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
     VALUES ($1, 'leumi', $2, $2, 'completed', '2025-06-01') RETURNING id::int AS id`,
    [incomeWs, clock.today],
  );
  const salary = await addCategory(incomeWs, "Paycheck", "income");
  for (const [month, description, amount] of [
    ["2026-04", "Salary A", 1000],
    ["2026-05", "Salary B", 1000],
    ["2026-06", "Salary C", 1000],
    ["2026-03", "Reversal", -3000],
  ] as const) {
    await pg.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, category_id, flow_type)
       VALUES ($1, '1234', $2, $2, $3, 'ILS', $3, 'ILS', $4, 'normal', 'completed', 'leumi',
               $5, $6, 'income', $7, 'income')`,
      [incomeWs, `${month}-15`, amount, description, incomeRun!.id, `pip-income-${seq++}`, salary],
    );
  }
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("Pip fact optional branches", () => {
  it("keeps a zero total category share finite", async () => {
    const period = await facts.currentBudgetPeriod(ws, clock.today);
    const spending = await facts.spendingFact(
      ws,
      "en",
      period.from,
      period.to,
      period.label,
      "Zero Sum",
    );
    expect(spending.scope).toBe("Zero Sum");
    expect(spending.spent.amount).toBe(0);
    expect(spending.categories[0]).toMatchObject({ name: "Zero Sum", share: 0 });
  });

  it("handles a zero income total and a medium confidence history", async () => {
    const income = await facts.incomeFact(incomeWs, "en");
    expect(income.largestSourceShare).toBe(0);
    expect(income.monthsWithIncome).toBe(3);
    expect(income.confidence).toBe("medium");
    expect(income.sources.every((source) => source.share === 0)).toBe(true);
  });

  it("fills optional budget lines, names and ratios", async () => {
    const period = await facts.currentBudgetPeriod(ws, clock.today);
    expect(period.from).toBe("2026-06-15");
    const budget = await facts.budgetFact(ws, "en");
    expect(budget.elapsedPercent).toBe(0);
    expect(budget.lines.length).toBeGreaterThanOrEqual(4);
    expect(budget.lines.some((line) => line.name === "No Spend")).toBe(true);
    expect(budget.lines.some((line) => line.name.startsWith("#"))).toBe(true);
    expect(budget.lines.find((line) => line.name === "Zero Budget")?.usedRatio).toBe(0);
  });

  it("reports cash and forecast without balances or paydays", async () => {
    const emptyCash = await facts.cashFact(emptyWs, "en");
    expect(emptyCash.safeToSpend).toBeNull();
    expect(emptyCash.bank).toBeNull();
    expect(emptyCash.accounts).toEqual([]);

    const emptyForecast = await facts.forecastFact(emptyWs, "en");
    expect(emptyForecast.low).toBeNull();

    const cash = await facts.cashFact(ws, "en");
    expect(cash.bank?.amount).toBe(5000);
    expect(cash.accounts[0]).toMatchObject({ provider: "leumi", account: "••1234" });

    const forecast = await facts.forecastFact(ws, "en");
    expect(forecast.low).not.toBeNull();
    expect(forecast.nextPayday).toBeNull();
  });

  it("falls back through asset values and fee fields", async () => {
    const fees = await facts.feesFact(ws, "en");
    expect(fees.last12Months.amount).toBe(0);
    expect(fees.fundFees).toHaveLength(2);
    const feeDeposit = fees.fundFees.find((fund) => fund.name === "Fee deposit");
    expect(feeDeposit).toMatchObject({ feePercent: null, depositFeePercent: 1 });
    expect(feeDeposit?.value.amount).toBe(1000);
    const feeNull = fees.fundFees.find((fund) => fund.name === "Fee null");
    expect(feeNull).toMatchObject({ feePercent: null });
    expect(feeNull?.value.amount).toBe(200);
    expect(fees.yearlyFundFee.amount).toBe(0);

    const netWorth = await facts.netWorthFact(ws, "en");
    expect(netWorth.assets.amount).toBe(1300);
    const noValue = netWorth.byType.find((row) => row.type === "other");
    expect(noValue?.amount.amount).toBe(0);

    const pension = await facts.pensionFact(ws, "en");
    expect(pension.products).toHaveLength(2);
    expect(pension.confidence).toBe("medium");
    expect(pension.monthlyDeposits.amount).toBe(0);
    const feeNullProduct = pension.products.find((product) => product.name === "Fee null");
    expect(feeNullProduct).toMatchObject({ feePercent: null, monthlyDeposit: { amount: 0 } });
  });

  it("keeps an absent rule category and kind as null", async () => {
    const rules = (await facts.rulesFact(ws)).rules;
    expect(rules.some((rule) => rule.categoryId === null)).toBe(true);
    expect(rules.some((rule) => rule.kind === null)).toBe(true);
  });

  it("projects an anomaly with a concrete amount", async () => {
    const insights = await facts.insightsFact(ws, "en");
    expect(insights.anomalies.length).toBeGreaterThan(0);
    expect(insights.anomalies[0].amount).not.toBeNull();
  });

  it("searches transactions with every optional filter and clamped limits", async () => {
    const all = await facts.transactionSearchFact(ws, "en", {});
    expect(all.total).toBeGreaterThan(0);
    const none = await facts.transactionSearchFact(ws, "en", { query: "no-such-merchant" });
    expect(none.total).toBe(0);
    const clampedLow = await facts.transactionSearchFact(ws, "en", { limit: 0 });
    expect(clampedLow.transactions).toHaveLength(1);
    const clampedHigh = await facts.transactionSearchFact(ws, "en", {
      from: "2026-06-01",
      to: "2026-06-30",
      category: "Spend",
      kind: "expense",
      limit: 100,
    });
    expect(clampedHigh.transactions.length).toBeLessThanOrEqual(50);
  });

  it("reads a full budget period as complete", async () => {
    await setPlan(ws, 16);
    expect((await facts.budgetFact(ws, "en")).elapsedPercent).toBe(100);
  });
});
