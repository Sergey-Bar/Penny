import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, addMonths, israelToday } from "@/lib/dates";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

// L1: build one dense household and ask every Pip fact for it. This makes each projection return
// real rows so a filter, join or aggregate that silently returns nothing is caught here.
let pg: TestDatabase;
let facts: typeof import("@/server/pip/facts");
let ws = 0;
let today = "";
let runId = 0;
let groceryId = 0;
let feesId = 0;
let seq = 0;

type TxnInput = {
  date: string;
  description: string;
  amount: number;
  kind?: "expense" | "income" | "transfer";
  provider?: string;
  account?: string;
  categoryId?: number | null;
  installmentNumber?: number | null;
  installmentTotal?: number | null;
};

async function addTxn(input: TxnInput): Promise<number> {
  const flowType = input.kind === "income" ? "income" : "expense";
  const row = await pg.owner.get<{ id: number }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, category_id, installment_number, installment_total, flow_type)
     VALUES ($1, $2, $3, $4, $5, 'ILS', $6, 'ILS', $7, 'normal', 'completed', $8, $9, $10, $11, $12, $13, $14, $15)
     RETURNING id::int AS id`,
    [
      ws,
      input.account ?? "1234",
      input.date,
      input.date,
      input.amount,
      input.amount,
      input.description,
      input.provider ?? "leumi",
      runId,
      `pip-rich-${seq++}`,
      input.kind ?? "expense",
      input.categoryId ?? null,
      input.installmentNumber ?? null,
      input.installmentTotal ?? null,
      flowType,
    ],
  );
  return row!.id;
}

async function addAsset(input: {
  name: string;
  type: string;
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
       (workspace_id, name, type, currency, manual_value, cost_basis, liquid, is_liability,
        fee_deposit, fee_balance, monthly_deposit)
     VALUES ($1, $2, $3, 'ILS', $4, $5, $6, $7, $8, $9, $10)`,
    [
      ws,
      input.name,
      input.type,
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

beforeAll(async () => {
  pg = await createTestDatabase("penny_pip_rich");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  facts = await import("@/server/pip/facts");

  today = israelToday();
  const workspace = await pg.owner.get<{ id: number }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Pip Rich', 'pip-rich') RETURNING id::int AS id",
  );
  ws = workspace!.id;
  const grocery = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, kind, color, icon)
     VALUES ($1, 'Groceries', 'expense', '#81B482', 'cart') RETURNING id::int AS id`,
    [ws],
  );
  groceryId = grocery!.id;
  const fees = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, kind, color, icon)
     VALUES ($1, 'Bank Fees', 'expense', '#81B482', 'receipt') RETURNING id::int AS id`,
    [ws],
  );
  feesId = fees!.id;
  const run = await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
     VALUES ($1, 'leumi', $2, $2, 'completed', $3) RETURNING id::int AS id`,
    [ws, today, addMonths(today, -12)],
  );
  runId = run!.id;

  await pg.owner.query(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at)
     VALUES ($1, 'leumi', '1234', 5200, $2)`,
    [ws, `${today} 06:00:00`],
  );

  for (let i = 0; i < 6; i++) {
    await addTxn({
      date: addMonths(today, -i),
      description: "Employer",
      amount: 10_000,
      kind: "income",
    });
  }

  await addTxn({ date: today, description: "Supermarket", amount: -320, categoryId: groceryId });
  await addTxn({
    date: today,
    description: "Phone",
    amount: -240,
    provider: "max",
    account: "9999",
    categoryId: groceryId,
    installmentNumber: 2,
    installmentTotal: 12,
  });
  await addTxn({
    date: addMonths(today, -1),
    description: "Account fee",
    amount: -25,
    categoryId: feesId,
  });

  await addTxn({
    date: addMonths(today, -2),
    description: "Netflix",
    amount: -50,
    provider: "max",
    account: "9999",
  });
  await addTxn({
    date: addMonths(today, -1),
    description: "Netflix",
    amount: -50,
    provider: "max",
    account: "9999",
  });
  await addTxn({
    date: today,
    description: "Netflix",
    amount: -60,
    provider: "max",
    account: "9999",
  });
  for (const day of [-14, -7, 0]) {
    await addTxn({
      date: addDays(today, day),
      description: "Gym",
      amount: -30,
      provider: "max",
      account: "9999",
    });
  }
  for (const month of [-24, -12, 0]) {
    await addTxn({ date: addMonths(today, month), description: "Domain", amount: -100 });
  }

  await pg.owner.query(
    `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments, status)
     VALUES ($1, 'Rent', 3000, $2, '1234', 'bank', 1, 'planned')`,
    [ws, addDays(today, -31)],
  );
  await pg.owner.query(
    `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments, status)
     VALUES ($1, 'Laptop', 2000, $2, '9999', 'card', 1, 'planned')`,
    [ws, addDays(today, 10)],
  );

  await pg.owner.query(
    `INSERT INTO goals (workspace_id, name, target_amount, target_date, saved_amount)
     VALUES ($1, 'Trip', 10000, $2, 2500), ($1, 'Emergency', 30000, $3, 6000)`,
    [ws, addMonths(today, 8), addMonths(today, 18)],
  );

  await addAsset({ name: "Brokerage", type: "stock", manualValue: 5_000, costBasis: 4_000 });
  await addAsset({ name: "Home", type: "real_estate", manualValue: 300_000, liquid: false });
  await addAsset({
    name: "Mortgage",
    type: "mortgage",
    manualValue: 100_000,
    liquid: false,
    isLiability: true,
  });
  await addAsset({
    name: "Pension",
    type: "pension",
    manualValue: 20_000,
    costBasis: 18_000,
    liquid: false,
    feeBalance: 0.5,
    monthlyDeposit: 500,
  });
  await addAsset({
    name: "Provident",
    type: "provident",
    manualValue: 15_000,
    liquid: false,
    feeDeposit: 0.8,
    monthlyDeposit: 300,
  });
  await addAsset({
    name: "Study fund",
    type: "study_fund",
    manualValue: 8_000,
    liquid: false,
    feeBalance: 0.3,
    monthlyDeposit: 200,
  });

  await pg.owner.query(
    `INSERT INTO insurance_policies (workspace_id, name, kind, provider, monthly_premium, renewal_month)
     VALUES ($1, 'Health A', 'health', 'Clalit', 120, '2027-01'),
            ($1, 'Health B', 'health', 'Maccabi', 80, NULL),
            ($1, 'Life', 'life', 'Harel', 60, '2027-05')`,
    [ws],
  );

  const ruleCategory = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, kind, color, icon)
     VALUES ($1, 'Transport', 'expense', '#81B482', 'bus') RETURNING id::int AS id`,
    [ws],
  );
  await pg.owner.query(
    `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
     VALUES ($1, 'merchant', 'contains', 'Dan', $2, 'expense')`,
    [ws, ruleCategory!.id],
  );

  const credential = await pg.owner.get<{ id: number }>(
    `INSERT INTO bank_credentials (workspace_id, provider, credentials_encrypted, iv, auth_tag)
     VALUES ($1, 'hapoalim', $2, $3, $4) RETURNING id::int AS id`,
    [ws, Buffer.from("x"), Buffer.from("y"), Buffer.from("z")],
  );
  await pg.owner.query(
    `INSERT INTO bank_credentials (workspace_id, provider, credentials_encrypted, iv, auth_tag)
     VALUES ($1, 'leumi', $2, $3, $4)`,
    [ws, Buffer.from("x"), Buffer.from("y"), Buffer.from("z")],
  );
  await pg.owner.query(
    `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, completed_at, status, error_message, scrape_from_date)
     VALUES ($1, 'hapoalim', $2, $3, $3, 'failed', $4, $5)`,
    [ws, credential!.id, today, "Login failed for user@example.com code 123456", today],
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("Pip facts on a populated household", () => {
  it("projects account balances, cards and transaction accounts", async () => {
    const accounts = await facts.accountsFact(ws, "en");
    expect(accounts.banks.length).toBe(1);
    expect(accounts.banks[0]).toMatchObject({ provider: "leumi", account: "••1234" });
    expect(accounts.totalBank.amount).toBe(5200);
    expect(accounts.cards).toContainEqual(
      expect.objectContaining({
        provider: "max",
        account: "••9999",
        transactions: expect.any(Number),
      }),
    );
    expect(accounts.transactionAccounts.find((a) => a.account === "••9999")?.kind).toBe("card");
  });

  it("computes spending, category and merchant totals with scoped filters", async () => {
    const period = await facts.currentBudgetPeriod(ws, today);
    const all = await facts.spendingFact(ws, "en", period.from, period.to, period.label);
    expect(all.scope).toBeNull();
    expect(all.spent.amount).toBeGreaterThan(0);
    expect(all.categories.length).toBeGreaterThan(0);
    expect(all.merchants.some((m) => m.merchant === "Supermarket")).toBe(true);

    const scoped = await facts.spendingFact(
      ws,
      "en",
      period.from,
      period.to,
      period.label,
      "Groceries",
    );
    expect(scoped.scope).toBe("Groceries");
    expect(scoped.income.amount).toBe(0);
    expect(scoped.spent.amount).toBeGreaterThan(0);

    const byMerchant = await facts.spendingFact(
      ws,
      "en",
      period.from,
      period.to,
      period.label,
      undefined,
      "super",
    );
    expect(byMerchant.scope).toBe("super");
    expect(byMerchant.transactionCount).toBeGreaterThan(0);
  });

  it("derives income stability and confidence from six months of salary", async () => {
    const income = await facts.incomeFact(ws, "en");
    expect(income.monthsWithIncome).toBe(6);
    expect(income.confidence).toBe("high");
    expect(income.averageMonthly.amount).toBe(10_000);
    expect(income.sources[0]).toMatchObject({ name: "Employer", count: 6 });
    expect(income.stability).toBe(1);
  });

  it("compares the budget to current spending and flags the overused line", async () => {
    const budgetCategory = await pg.owner.get<{ id: number }>(
      "SELECT COALESCE(parent_id, id)::int AS id FROM categories WHERE id = $1",
      [groceryId],
    );
    await pg.owner.query(
      "INSERT INTO budgets (workspace_id, category_id, monthly_amount) VALUES ($1, $2, 100)",
      [ws, budgetCategory!.id],
    );
    const budget = await facts.budgetFact(ws, "en");
    expect(budget.planned.amount).toBe(100);
    expect(budget.spent.amount).toBeGreaterThan(100);
    expect(budget.remaining.amount).toBeLessThan(0);
    const line = budget.lines.find((l) => l.categoryId === budgetCategory!.id);
    expect(line?.usedRatio).toBeGreaterThan(1);
  });

  it("reads cash to payday from the synced bank balance", async () => {
    const cash = await facts.cashFact(ws, "en");
    expect(cash.safeToSpend).not.toBeNull();
    expect(cash.bank?.amount).toBe(5200);
    expect(cash.accounts[0]).toMatchObject({ provider: "leumi", account: "••1234" });
  });

  it("projects the account forecast from balances and salary", async () => {
    const forecast = await facts.forecastFact(ws, "en");
    expect(forecast.low).not.toBeNull();
    expect(forecast.days.length).toBeGreaterThan(0);
    expect(forecast.nextPayday).not.toBeNull();
  });

  it("reports goal progress and their totals", async () => {
    const goals = await facts.goalsFact(ws, "en");
    expect(goals.goals).toHaveLength(2);
    expect(goals.totalTarget.amount).toBe(40_000);
    expect(goals.totalSaved.amount).toBe(8_500);
    expect(goals.goals.find((g) => g.name === "Trip")?.progress).toBeCloseTo(0.25);
  });

  it("lists active recurring charges, including a price increase", async () => {
    const recurring = await facts.recurringFact(ws, "en");
    const merchants = recurring.items.map((i) => i.merchant);
    expect(merchants).toContain("netflix");
    expect(merchants).toContain("gym");
    expect(merchants).toContain("domain");
    expect(recurring.monthlyTotal.amount).toBeGreaterThan(0);
    expect(recurring.items.find((i) => i.merchant === "netflix")?.priceChange).not.toBeNull();
  });

  it("summarises fees, fund fees and net worth", async () => {
    const fees = await facts.feesFact(ws, "en");
    expect(fees.feeTransactions.some((f) => f.name === "Bank Fees")).toBe(true);
    expect(fees.fundFees).toHaveLength(3);
    expect(fees.yearlyFundFee.amount).toBeGreaterThan(0);

    const netWorth = await facts.netWorthFact(ws, "en");
    expect(netWorth.assets.amount).toBe(348_000);
    expect(netWorth.liabilities.amount).toBe(100_000);
    expect(netWorth.netWorth.amount).toBe(248_000);
    expect(netWorth.liquid.amount).toBe(5_000);
    expect(netWorth.illiquidShare).toBeGreaterThan(0);
    expect(netWorth.byType.map((t) => t.type)).toContain("real_estate");
  });

  it("summarises pension products and insurance coverage gaps", async () => {
    const pension = await facts.pensionFact(ws, "en");
    expect(pension.products).toHaveLength(3);
    expect(pension.confidence).toBe("high");
    expect(pension.value.amount).toBe(43_000);
    expect(pension.monthlyDeposits.amount).toBe(1_000);
    expect(pension.averageBalanceFee).toBeCloseTo(0.4);

    const insurance = await facts.insuranceFact(ws, "en");
    expect(insurance.monthlyPremium.amount).toBe(260);
    expect(insurance.duplicateKinds).toEqual([{ kind: "health", count: 2 }]);
    expect(insurance.missingKinds).toContain("car");
    expect(insurance.confidence).toBe("high");
  });

  it("lists planned items and separates the overdue one", async () => {
    const planned = await facts.plannedFact(ws, "en");
    expect(planned.plannedCount).toBe(2);
    expect(planned.overdue).toBe(1);
    expect(planned.items).toHaveLength(2);
    expect(planned.upcoming.amount).toBeGreaterThan(0);
  });

  it("includes installments, subscriptions and current-month totals in insights", async () => {
    const insights = await facts.insightsFact(ws, "en");
    expect(insights.monthTotal.amount).toBeGreaterThan(0);
    expect(insights.topCategories.length).toBeGreaterThan(0);
    expect(insights.installments.length).toBeGreaterThan(0);
    expect(insights.installments.length).toBeLessThanOrEqual(6);
    expect(insights.subscriptionCount).toBeGreaterThanOrEqual(3);
  });

  it("sanitises a credential error and reports never-synced accounts", async () => {
    const sync = await facts.syncFact(ws);
    const hapoalim = sync.credentials.find((c) => c.provider === "hapoalim");
    expect(hapoalim).toMatchObject({ status: "error" });
    expect(hapoalim?.errorMessage).not.toContain("user@example.com");
    expect(hapoalim?.errorMessage).toContain("[email]");
    expect(hapoalim?.errorMessage).not.toContain("123456");
    const leumi = sync.credentials.find((c) => c.provider === "leumi");
    expect(leumi).toMatchObject({ status: "never", errorMessage: null });
  });

  it("returns categories, rules and filtered transaction searches", async () => {
    expect((await facts.categoriesFact(ws)).categories.some((c) => c.name === "Groceries")).toBe(
      true,
    );
    const rule = (await facts.rulesFact(ws)).rules[0];
    expect(rule).toMatchObject({ field: "merchant", op: "contains", value: "Dan" });
    expect(rule.categoryId).toBeGreaterThan(0);
    expect(rule.kind).toBe("expense");

    const period = await facts.currentBudgetPeriod(ws, today);
    const search = await facts.transactionSearchFact(ws, "en", {
      from: period.from,
      to: period.to,
      category: "Groceries",
      kind: "expense",
      limit: 1,
    });
    expect(search.total).toBeGreaterThan(0);
    expect(search.transactions).toHaveLength(1);
    expect(search.transactions[0].category).toBeTruthy();
  });
});
