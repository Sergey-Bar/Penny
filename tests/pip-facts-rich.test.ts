import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { addDays, addMonths, israelToday } from "@/lib/dates";
import type { AssetInput } from "@/lib/types";

// L1: build one dense household and ask every Pip fact for it. The existing facts test only
// proves the shapes on a sparse workspace; this one makes each projection return real rows so a
// filter, join or aggregate that silently returns nothing is caught here.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-pip-rich-"));

let facts: typeof import("@/server/pip/facts");
let db: Database.Database;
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

function addTxn(input: TxnInput): number {
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_id, installment_number, installment_total)
         VALUES (?, ?, ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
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
      ).lastInsertRowid,
  );
}

function asset(input: Partial<AssetInput> & Pick<AssetInput, "name" | "type">): AssetInput {
  return {
    currency: "ILS",
    symbol: null,
    quantity: null,
    manualValue: null,
    costBasis: null,
    liquid: true,
    note: null,
    feeDeposit: null,
    feeBalance: null,
    monthlyDeposit: null,
    interestRate: null,
    monthlyPayment: null,
    ...input,
  } as AssetInput;
}

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  facts = await import("@/server/pip/facts");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  const { ensureCategory } = await import("@/server/db/queries/categories");
  const { createAssets } = await import("@/server/db/queries/assets");
  const { upsertGoal } = await import("@/server/db/queries/plan");

  today = israelToday();
  ws = createWorkspace("Pip Rich").id;
  groceryId = ensureCategory(ws, "Groceries", "cart", "expense").id;
  feesId = ensureCategory(ws, "Bank Fees", "receipt", "expense").id;
  runId = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
         VALUES (?, 'leumi', ?, ?, 'completed', ?)`,
      )
      .run(ws, today, today, addMonths(today, -12)).lastInsertRowid,
  );

  db.prepare(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at)
     VALUES (?, 'leumi', '1234', 5200, ?)`,
  ).run(ws, `${today} 06:00:00`);

  for (let i = 0; i < 6; i++) {
    addTxn({
      date: addMonths(today, -i),
      description: "Employer",
      amount: 10_000,
      kind: "income",
    });
  }

  addTxn({ date: today, description: "Supermarket", amount: -320, categoryId: groceryId });
  addTxn({
    date: today,
    description: "Phone",
    amount: -240,
    provider: "max",
    account: "9999",
    categoryId: groceryId,
    installmentNumber: 2,
    installmentTotal: 12,
  });
  addTxn({
    date: addMonths(today, -1),
    description: "Account fee",
    amount: -25,
    categoryId: feesId,
  });

  // Three monthly charges with a price increase, a weekly charge and a yearly charge.
  addTxn({
    date: addMonths(today, -2),
    description: "Netflix",
    amount: -50,
    provider: "max",
    account: "9999",
  });
  addTxn({
    date: addMonths(today, -1),
    description: "Netflix",
    amount: -50,
    provider: "max",
    account: "9999",
  });
  addTxn({ date: today, description: "Netflix", amount: -60, provider: "max", account: "9999" });
  for (const day of [-14, -7, 0]) {
    addTxn({
      date: addDays(today, day),
      description: "Gym",
      amount: -30,
      provider: "max",
      account: "9999",
    });
  }
  for (const month of [-24, -12, 0]) {
    addTxn({ date: addMonths(today, month), description: "Domain", amount: -100 });
  }

  db.prepare(
    `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments, status)
     VALUES (?, 'Rent', 3000, ?, '1234', 'bank', 1, 'planned')`,
  ).run(ws, addDays(today, -31));
  db.prepare(
    `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments, status)
     VALUES (?, 'Laptop', 2000, ?, '9999', 'card', 1, 'planned')`,
  ).run(ws, addDays(today, 10));

  upsertGoal(ws, {
    name: "Trip",
    targetAmount: 10_000,
    targetDate: addMonths(today, 8),
    savedAmount: 2_500,
    trip: null,
  });
  upsertGoal(ws, {
    name: "Emergency",
    targetAmount: 30_000,
    targetDate: addMonths(today, 18),
    savedAmount: 6_000,
    trip: null,
  });

  createAssets(ws, [
    asset({ name: "Brokerage", type: "stock", manualValue: 5_000, costBasis: 4_000 }),
    asset({ name: "Home", type: "real_estate", manualValue: 300_000, liquid: false }),
    asset({ name: "Mortgage", type: "mortgage", manualValue: 100_000, liquid: false }),
    asset({
      name: "Pension",
      type: "pension",
      manualValue: 20_000,
      costBasis: 18_000,
      liquid: false,
      feeBalance: 0.5,
      monthlyDeposit: 500,
    }),
    asset({
      name: "Provident",
      type: "provident",
      manualValue: 15_000,
      liquid: false,
      feeDeposit: 0.8,
      monthlyDeposit: 300,
    }),
    asset({
      name: "Study fund",
      type: "study_fund",
      manualValue: 8_000,
      liquid: false,
      feeBalance: 0.3,
      monthlyDeposit: 200,
    }),
  ]);

  const insurance = db.prepare(
    `INSERT INTO insurance_policies (workspace_id, name, kind, provider, monthly_premium, renewal_month)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  insurance.run(ws, "Health A", "health", "Clalit", 120, "2027-01");
  insurance.run(ws, "Health B", "health", "Maccabi", 80, null);
  insurance.run(ws, "Life", "life", "Harel", 60, "2027-05");

  const ruleCategory = ensureCategory(ws, "Transport", "bus", "expense").id;
  db.prepare(
    `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
     VALUES (?, 'merchant', 'contains', 'Dan', ?, 'expense')`,
  ).run(ws, ruleCategory);

  const credential = Number(
    db
      .prepare(
        `INSERT INTO bank_credentials (workspace_id, provider, credentials_encrypted, iv, auth_tag)
         VALUES (?, 'hapoalim', ?, ?, ?)`,
      )
      .run(ws, Buffer.from("x"), Buffer.from("y"), Buffer.from("z")).lastInsertRowid,
  );
  db.prepare(
    `INSERT INTO bank_credentials (workspace_id, provider, credentials_encrypted, iv, auth_tag)
     VALUES (?, 'leumi', ?, ?, ?)`,
  ).run(ws, Buffer.from("x"), Buffer.from("y"), Buffer.from("z"));
  db.prepare(
    `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, completed_at, status, error_message, scrape_from_date)
     VALUES (?, 'hapoalim', ?, ?, ?, 'failed', ?, ?)`,
  ).run(ws, credential, today, today, "Login failed for user@example.com code 123456", today);
});

describe("Pip facts on a populated household", () => {
  it("projects account balances, cards and transaction accounts", () => {
    const accounts = facts.accountsFact(ws, "en");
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

  it("computes spending, category and merchant totals with scoped filters", () => {
    const period = facts.currentBudgetPeriod(ws, today);
    const all = facts.spendingFact(ws, "en", period.from, period.to, period.label);
    expect(all.scope).toBeNull();
    expect(all.spent.amount).toBeGreaterThan(0);
    expect(all.categories.length).toBeGreaterThan(0);
    expect(all.merchants.some((m) => m.merchant === "Supermarket")).toBe(true);

    const scoped = facts.spendingFact(ws, "en", period.from, period.to, period.label, "Groceries");
    expect(scoped.scope).toBe("Groceries");
    expect(scoped.income.amount).toBe(0);
    expect(scoped.spent.amount).toBeGreaterThan(0);

    const byMerchant = facts.spendingFact(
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

  it("derives income stability and confidence from six months of salary", () => {
    const income = facts.incomeFact(ws, "en");
    expect(income.monthsWithIncome).toBe(6);
    expect(income.confidence).toBe("high");
    expect(income.averageMonthly.amount).toBe(10_000);
    expect(income.sources[0]).toMatchObject({ name: "Employer", count: 6 });
    expect(income.stability).toBe(1);
  });

  it("compares the budget to current spending and flags the overused line", () => {
    const budgetCategory = (
      db
        .prepare("SELECT COALESCE(parent_id, id) AS id FROM categories WHERE id = ?")
        .get(groceryId) as { id: number }
    ).id;
    db.prepare(
      "INSERT INTO budgets (workspace_id, category_id, monthly_amount) VALUES (?, ?, 100)",
    ).run(ws, budgetCategory);
    const budget = facts.budgetFact(ws, "en");
    expect(budget.planned.amount).toBe(100);
    expect(budget.spent.amount).toBeGreaterThan(100);
    expect(budget.remaining.amount).toBeLessThan(0);
    const line = budget.lines.find((l) => l.categoryId === budgetCategory);
    expect(line?.usedRatio).toBeGreaterThan(1);
  });

  it("reads cash to payday from the synced bank balance", () => {
    const cash = facts.cashFact(ws, "en");
    expect(cash.safeToSpend).not.toBeNull();
    expect(cash.bank?.amount).toBe(5200);
    expect(cash.accounts[0]).toMatchObject({ provider: "leumi", account: "••1234" });
  });

  it("projects the account forecast from balances and salary", () => {
    const forecast = facts.forecastFact(ws, "en");
    expect(forecast.low).not.toBeNull();
    expect(forecast.days.length).toBeGreaterThan(0);
    expect(forecast.nextPayday).not.toBeNull();
  });

  it("reports goal progress and their totals", () => {
    const goals = facts.goalsFact(ws, "en");
    expect(goals.goals).toHaveLength(2);
    expect(goals.totalTarget.amount).toBe(40_000);
    expect(goals.totalSaved.amount).toBe(8_500);
    expect(goals.goals.find((g) => g.name === "Trip")?.progress).toBeCloseTo(0.25);
  });

  it("lists active recurring charges, including a price increase", () => {
    const recurring = facts.recurringFact(ws, "en");
    const merchants = recurring.items.map((i) => i.merchant);
    expect(merchants).toContain("netflix");
    expect(merchants).toContain("gym");
    expect(merchants).toContain("domain");
    expect(recurring.monthlyTotal.amount).toBeGreaterThan(0);
    expect(recurring.items.find((i) => i.merchant === "netflix")?.priceChange).not.toBeNull();
  });

  it("summarises fees, fund fees and net worth", () => {
    const fees = facts.feesFact(ws, "en");
    expect(fees.feeTransactions.some((f) => f.name === "Bank Fees")).toBe(true);
    expect(fees.fundFees).toHaveLength(3);
    expect(fees.yearlyFundFee.amount).toBeGreaterThan(0);

    const netWorth = facts.netWorthFact(ws, "en");
    expect(netWorth.assets.amount).toBe(348_000);
    expect(netWorth.liabilities.amount).toBe(100_000);
    expect(netWorth.netWorth.amount).toBe(248_000);
    expect(netWorth.liquid.amount).toBe(5_000);
    expect(netWorth.illiquidShare).toBeGreaterThan(0);
    expect(netWorth.byType.map((t) => t.type)).toContain("real_estate");
  });

  it("summarises pension products and insurance coverage gaps", () => {
    const pension = facts.pensionFact(ws, "en");
    expect(pension.products).toHaveLength(3);
    expect(pension.confidence).toBe("high");
    expect(pension.value.amount).toBe(43_000);
    expect(pension.monthlyDeposits.amount).toBe(1_000);
    expect(pension.averageBalanceFee).toBeCloseTo(0.4);

    const insurance = facts.insuranceFact(ws, "en");
    expect(insurance.monthlyPremium.amount).toBe(260);
    expect(insurance.duplicateKinds).toEqual([{ kind: "health", count: 2 }]);
    expect(insurance.missingKinds).toContain("car");
    expect(insurance.confidence).toBe("high");
  });

  it("lists planned items and separates the overdue one", () => {
    const planned = facts.plannedFact(ws, "en");
    expect(planned.plannedCount).toBe(2);
    expect(planned.overdue).toBe(1);
    expect(planned.items).toHaveLength(2);
    expect(planned.upcoming.amount).toBeGreaterThan(0);
  });

  it("includes installments, subscriptions and current-month totals in insights", () => {
    const insights = facts.insightsFact(ws, "en");
    expect(insights.monthTotal.amount).toBeGreaterThan(0);
    expect(insights.topCategories.length).toBeGreaterThan(0);
    expect(insights.installments.length).toBeGreaterThan(0);
    expect(insights.installments.length).toBeLessThanOrEqual(6);
    expect(insights.subscriptionCount).toBeGreaterThanOrEqual(3);
  });

  it("sanitises a credential error and reports never-synced accounts", () => {
    const sync = facts.syncFact(ws);
    const hapoalim = sync.credentials.find((c) => c.provider === "hapoalim");
    expect(hapoalim).toMatchObject({ status: "error" });
    expect(hapoalim?.errorMessage).not.toContain("user@example.com");
    expect(hapoalim?.errorMessage).toContain("[email]");
    expect(hapoalim?.errorMessage).not.toContain("123456");
    const leumi = sync.credentials.find((c) => c.provider === "leumi");
    expect(leumi).toMatchObject({ status: "never", errorMessage: null });
  });

  it("returns categories, rules and filtered transaction searches", () => {
    expect(facts.categoriesFact(ws).categories.some((c) => c.name === "Groceries")).toBe(true);
    const rule = facts.rulesFact(ws).rules[0];
    expect(rule).toMatchObject({ field: "merchant", op: "contains", value: "Dan" });
    expect(rule.categoryId).toBeGreaterThan(0);
    expect(rule.kind).toBe("expense");

    const period = facts.currentBudgetPeriod(ws, today);
    const search = facts.transactionSearchFact(ws, "en", {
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
