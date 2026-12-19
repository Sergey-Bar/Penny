import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-pip-branches-"));

const clock = vi.hoisted(() => ({ today: "2026-06-15" }));
vi.mock("@/server/lib/date-utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/date-utils")>();
  return { ...actual, israelToday: () => clock.today };
});

let facts: typeof import("@/server/pip/facts");
let db: Database.Database;
let ws = 0;
let emptyWs = 0;
let incomeWs = 0;
let categoryId = 0;
let runId = 0;
let seq = 0;

function addCategory(workspace: number, name: string, kind: "expense" | "income") {
  return Number(
    db
      .prepare(
        `INSERT INTO categories (workspace_id, name, kind, color, icon)
         VALUES (?, ?, ?, '#81B482', 'cart')`,
      )
      .run(workspace, name, kind).lastInsertRowid,
  );
}

function addTxn(input: {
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
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_id, installment_number, installment_total)
         VALUES (?, ?, ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', ?, ?, ?, ?, ?, NULL, ?)`,
      )
      .run(
        input.workspace ?? ws,
        input.account ?? "1234",
        input.date ?? clock.today,
        input.date ?? clock.today,
        input.amount,
        input.amount,
        input.description,
        input.provider ?? "leumi",
        runId,
        `pip-branches-${seq++}`,
        input.kind ?? "expense",
        input.category ?? null,
        input.installmentTotal ?? null,
      ).lastInsertRowid,
  );
}

function addAsset(input: {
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
  db.prepare(
    `INSERT INTO assets
       (workspace_id, name, type, currency, symbol, quantity, manual_value, cost_basis,
        liquid, is_liability, fee_deposit, fee_balance, monthly_deposit)
     VALUES (?, ?, ?, 'ILS', ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    ws,
    input.name,
    input.type,
    input.symbol ?? "SYM",
    input.manualValue ?? null,
    input.costBasis ?? null,
    input.liquid === false ? 0 : 1,
    input.isLiability ? 1 : 0,
    input.feeDeposit ?? null,
    input.feeBalance ?? null,
    input.monthlyDeposit ?? null,
  );
}

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  facts = await import("@/server/pip/facts");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  const { getPlan, savePlan } = await import("@/server/db/queries/plan");

  ws = createWorkspace("Pip Fact Branches").id;
  emptyWs = createWorkspace("Pip Fact Empty").id;
  incomeWs = createWorkspace("Pip Fact Income").id;

  clock.today = "2026-06-15";
  runId = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
         VALUES (?, 'leumi', ?, ?, 'completed', ?)`,
      )
      .run(ws, clock.today, clock.today, "2026-06-01").lastInsertRowid,
  );

  categoryId = addCategory(ws, "Zero Sum", "expense");
  addTxn({ description: "Zero purchase", amount: -100, category: categoryId });
  addTxn({ description: "Zero refund", amount: 100, category: categoryId });

  const spendCategory = addCategory(ws, "Spend", "expense");
  const noSpendCategory = addCategory(ws, "No Spend", "expense");
  const zeroBudgetCategory = addCategory(ws, "Zero Budget", "expense");
  const incomeCategory = addCategory(ws, "Income Category", "income");
  addTxn({ description: "Spend", amount: -100, category: spendCategory });
  addTxn({ description: "BrandNew", amount: -600, account: "7777" });

  const budget = db.prepare(
    "INSERT INTO budgets (workspace_id, category_id, monthly_amount) VALUES (?, ?, ?)",
  );
  budget.run(ws, spendCategory, 1000);
  budget.run(ws, noSpendCategory, 500);
  budget.run(ws, zeroBudgetCategory, 0);
  budget.run(ws, incomeCategory, 100);

  db.prepare(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at)
     VALUES (?, 'leumi', '1234', 5000, ?)`,
  ).run(ws, `${clock.today} 06:00:00`);

  addAsset({
    name: "Cost only",
    type: "stock",
    symbol: "COST",
    costBasis: 100,
  });
  addAsset({
    name: "No value",
    type: "other",
    symbol: "EMPTY",
  });
  addAsset({
    name: "Fee deposit",
    type: "fund",
    manualValue: 1000,
    feeDeposit: 1,
    liquid: false,
  });
  addAsset({
    name: "Fee null",
    type: "pension",
    symbol: "FNULL",
    costBasis: 200,
    liquid: false,
  });

  db.prepare(
    `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
     VALUES (?, 'merchant', 'contains', 'NoCat', NULL, 'income')`,
  ).run(ws);
  db.prepare(
    `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
     VALUES (?, 'merchant', 'contains', 'NoKind', ?, NULL)`,
  ).run(ws, spendCategory);

  const plan = getPlan(ws);
  savePlan(ws, { ...plan, monthStartDay: 15 });

  const incomeRun = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
         VALUES (?, 'leumi', ?, ?, 'completed', ?)`,
      )
      .run(incomeWs, clock.today, clock.today, "2025-06-01").lastInsertRowid,
  );
  const salary = addCategory(incomeWs, "Paycheck", "income");
  for (const [month, description, amount] of [
    ["2026-04", "Salary A", 1000],
    ["2026-05", "Salary B", 1000],
    ["2026-06", "Salary C", 1000],
    ["2026-03", "Reversal", -3000],
  ] as const) {
    db.prepare(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, category_id)
       VALUES (?, '1234', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'leumi', ?, ?, 'income', ?)`,
    ).run(
      incomeWs,
      `${month}-15`,
      `${month}-15`,
      amount,
      amount,
      description,
      incomeRun,
      `pip-income-${seq++}`,
      salary,
    );
  }
});

describe("Pip fact optional branches", () => {
  it("keeps a zero total category share finite", () => {
    const period = facts.currentBudgetPeriod(ws, clock.today);
    const spending = facts.spendingFact(ws, "en", period.from, period.to, period.label, "Zero Sum");
    expect(spending.scope).toBe("Zero Sum");
    expect(spending.spent.amount).toBe(0);
    expect(spending.categories[0]).toMatchObject({ name: "Zero Sum", share: 0 });
  });

  it("handles a zero income total and a medium confidence history", () => {
    const income = facts.incomeFact(incomeWs, "en");
    expect(income.largestSourceShare).toBe(0);
    expect(income.monthsWithIncome).toBe(3);
    expect(income.confidence).toBe("medium");
    expect(income.sources.every((source) => source.share === 0)).toBe(true);
  });

  it("fills optional budget lines, names and ratios", () => {
    const period = facts.currentBudgetPeriod(ws, clock.today);
    expect(period.from).toBe("2026-06-15");
    const budget = facts.budgetFact(ws, "en");
    expect(budget.elapsedPercent).toBe(0);
    expect(budget.lines.length).toBeGreaterThanOrEqual(4);
    expect(budget.lines.some((line) => line.name === "No Spend")).toBe(true);
    expect(budget.lines.some((line) => line.name.startsWith("#"))).toBe(true);
    expect(budget.lines.find((line) => line.name === "Zero Budget")?.usedRatio).toBe(0);
  });

  it("reports cash and forecast without balances or paydays", () => {
    const emptyCash = facts.cashFact(emptyWs, "en");
    expect(emptyCash.safeToSpend).toBeNull();
    expect(emptyCash.bank).toBeNull();
    expect(emptyCash.accounts).toEqual([]);

    const emptyForecast = facts.forecastFact(emptyWs, "en");
    expect(emptyForecast.low).toBeNull();

    const cash = facts.cashFact(ws, "en");
    expect(cash.bank?.amount).toBe(5000);
    expect(cash.accounts[0]).toMatchObject({ provider: "leumi", account: "••1234" });

    const forecast = facts.forecastFact(ws, "en");
    expect(forecast.low).not.toBeNull();
    expect(forecast.nextPayday).toBeNull();
  });

  it("falls back through asset values and fee fields", () => {
    const fees = facts.feesFact(ws, "en");
    expect(fees.last12Months.amount).toBe(0);
    expect(fees.fundFees).toHaveLength(2);
    const feeDeposit = fees.fundFees.find((fund) => fund.name === "Fee deposit");
    // A deposit fee is charged on deposits, not on the balance.
    expect(feeDeposit).toMatchObject({ feePercent: null, depositFeePercent: 1 });
    expect(feeDeposit?.value.amount).toBe(1000);
    const feeNull = fees.fundFees.find((fund) => fund.name === "Fee null");
    expect(feeNull).toMatchObject({ feePercent: null });
    expect(feeNull?.value.amount).toBe(200);
    expect(fees.yearlyFundFee.amount).toBe(0);

    const netWorth = facts.netWorthFact(ws, "en");
    expect(netWorth.assets.amount).toBe(1300);
    const noValue = netWorth.byType.find((row) => row.type === "other");
    expect(noValue?.amount.amount).toBe(0);

    const pension = facts.pensionFact(ws, "en");
    expect(pension.products).toHaveLength(2);
    expect(pension.confidence).toBe("medium");
    expect(pension.monthlyDeposits.amount).toBe(0);
    const feeNullProduct = pension.products.find((product) => product.name === "Fee null");
    expect(feeNullProduct).toMatchObject({ feePercent: null, monthlyDeposit: { amount: 0 } });
  });

  it("keeps an absent rule category and kind as null", () => {
    const rules = facts.rulesFact(ws).rules;
    expect(rules.some((rule) => rule.categoryId === null)).toBe(true);
    expect(rules.some((rule) => rule.kind === null)).toBe(true);
  });

  it("projects an anomaly with a concrete amount", () => {
    const insights = facts.insightsFact(ws, "en");
    expect(insights.anomalies.length).toBeGreaterThan(0);
    expect(insights.anomalies[0].amount).not.toBeNull();
  });

  it("searches transactions with every optional filter and clamped limits", () => {
    const all = facts.transactionSearchFact(ws, "en", {});
    expect(all.total).toBeGreaterThan(0);
    const none = facts.transactionSearchFact(ws, "en", { query: "no-such-merchant" });
    expect(none.total).toBe(0);
    const clampedLow = facts.transactionSearchFact(ws, "en", { limit: 0 });
    expect(clampedLow.transactions).toHaveLength(1);
    const clampedHigh = facts.transactionSearchFact(ws, "en", {
      from: "2026-06-01",
      to: "2026-06-30",
      category: "Spend",
      kind: "expense",
      limit: 100,
    });
    expect(clampedHigh.transactions.length).toBeLessThanOrEqual(50);
  });

  it("reads a full budget period as complete", async () => {
    const { getPlan, savePlan } = await import("@/server/db/queries/plan");
    savePlan(ws, { ...getPlan(ws), monthStartDay: 16 });
    expect(facts.budgetFact(ws, "en").elapsedPercent).toBe(100);
  });
});
