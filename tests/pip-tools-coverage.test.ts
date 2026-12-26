import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PipLocale } from "@/lib/pip";

const mocks = vi.hoisted(() => ({
  state: { cashMissing: false, forecastMissing: false },
  readMemory: vi.fn(),
  addMemory: vi.fn(),
  deleteMemory: vi.fn(),
  accountsFact: vi.fn(),
  budgetFact: vi.fn(),
  cashFact: vi.fn(),
  categoriesFact: vi.fn(),
  currentBudgetPeriod: vi.fn(),
  feesFact: vi.fn(),
  forecastFact: vi.fn(),
  goalsFact: vi.fn(),
  incomeFact: vi.fn(),
  insightsFact: vi.fn(),
  insuranceFact: vi.fn(),
  netWorthFact: vi.fn(),
  pensionFact: vi.fn(),
  plannedFact: vi.fn(),
  recurringFact: vi.fn(),
  rulesFact: vi.fn(),
  spendingFact: vi.fn(),
  syncFact: vi.fn(),
  transactionSearchFact: vi.fn(),
  getAssetsPayload: vi.fn(),
  getMonthlyAverages: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/pip/facts", () => ({
  money: (amount: number) => ({
    amount,
    minor: Math.round(amount * 100),
    currency: "ILS",
    formatted: `ILS ${amount}`,
  }),
  percent: (value: number, digits = 0) => `${value.toFixed(digits)}%`,
  accountsFact: mocks.accountsFact,
  budgetFact: mocks.budgetFact,
  cashFact: mocks.cashFact,
  categoriesFact: mocks.categoriesFact,
  currentBudgetPeriod: mocks.currentBudgetPeriod,
  feesFact: mocks.feesFact,
  forecastFact: mocks.forecastFact,
  goalsFact: mocks.goalsFact,
  incomeFact: mocks.incomeFact,
  insightsFact: mocks.insightsFact,
  insuranceFact: mocks.insuranceFact,
  netWorthFact: mocks.netWorthFact,
  pensionFact: mocks.pensionFact,
  plannedFact: mocks.plannedFact,
  recurringFact: mocks.recurringFact,
  rulesFact: mocks.rulesFact,
  spendingFact: mocks.spendingFact,
  syncFact: mocks.syncFact,
  transactionSearchFact: mocks.transactionSearchFact,
}));
vi.mock("@/server/pip/repository", () => ({
  readMemory: mocks.readMemory,
  addMemory: mocks.addMemory,
  deleteMemory: mocks.deleteMemory,
}));
vi.mock("@/server/markets/portfolio", () => ({
  getAssetsPayload: mocks.getAssetsPayload,
}));
vi.mock("@/server/db/queries/fi", () => ({
  getMonthlyAverages: mocks.getMonthlyAverages,
}));

import { availableToolNames, runTool } from "@/server/pip/tools";

const AS_OF = "2026-11-27T00:00:00.000Z";
const locales: PipLocale[] = ["en", "he", "fr", "ru"];
const context = (locale: PipLocale) => ({
  workspaceId: 1,
  profileId: null,
  locale,
  today: "2026-11-27",
});
const call = (name: string, locale: PipLocale, input: unknown = {}) =>
  runTool(name, context(locale), input);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.state.cashMissing = false;
  mocks.state.forecastMissing = false;

  mocks.accountsFact.mockReturnValue({
    asOf: AS_OF,
    totalBank: { formatted: "ILS 1000" },
  });
  mocks.transactionSearchFact.mockReturnValue({
    asOf: AS_OF,
    total: 2,
    transactions: [{ id: 1 }, { id: 2 }],
  });
  mocks.currentBudgetPeriod.mockImplementation((_ws: number, date?: string) =>
    date && date < "2026-11-01"
      ? { from: "2026-10-01", to: "2026-10-31", label: "2026-10" }
      : { from: "2026-11-01", to: "2026-11-30", label: "2026-11" },
  );
  mocks.spendingFact.mockImplementation(
    (
      _workspaceId: number,
      _locale: PipLocale,
      from: string,
      to: string,
      label: string,
      category?: string,
    ) => ({
      asOf: AS_OF,
      scope: category ?? null,
      spent: { formatted: "ILS 100", amount: 100 },
      income: { formatted: "ILS 250", amount: 250 },
      period: { from, to, label },
      categories: [],
      merchants: [],
    }),
  );
  mocks.incomeFact.mockReturnValue({
    asOf: AS_OF,
    averageMonthly: { formatted: "ILS 9000" },
    stability: 0.85,
  });
  mocks.budgetFact.mockReturnValue({
    asOf: AS_OF,
    planned: { formatted: "ILS 5000" },
    spent: { formatted: "ILS 2000" },
    remaining: { formatted: "ILS 3000" },
  });
  mocks.cashFact.mockImplementation(() =>
    mocks.state.cashMissing
      ? { asOf: AS_OF, safeToSpend: null }
      : {
          asOf: AS_OF,
          safeToSpend: { formatted: "ILS 400" },
          until: "2026-11-28",
          daysLeft: 3,
        },
  );
  mocks.forecastFact.mockImplementation(() =>
    mocks.state.forecastMissing
      ? { asOf: AS_OF, low: null }
      : { asOf: AS_OF, low: { amount: { formatted: "ILS 100" }, date: "2026-11-20" } },
  );
  mocks.goalsFact.mockReturnValue({
    asOf: AS_OF,
    goals: [{ id: 1 }, { id: 2 }],
    totalSaved: { formatted: "ILS 1000" },
    totalTarget: { formatted: "ILS 5000" },
  });
  mocks.recurringFact.mockReturnValue({
    asOf: AS_OF,
    items: [{ merchant: "A" }],
    monthlyTotal: { formatted: "ILS 50" },
  });
  mocks.feesFact.mockReturnValue({ asOf: AS_OF, last12Months: { formatted: "ILS 120" } });
  mocks.netWorthFact.mockReturnValue({
    asOf: AS_OF,
    netWorth: { formatted: "ILS 100000" },
    illiquidShare: 0.25,
  });
  mocks.pensionFact.mockReturnValue({
    asOf: AS_OF,
    value: { formatted: "ILS 200000" },
    monthlyDeposits: { formatted: "ILS 1500" },
  });
  mocks.insuranceFact.mockReturnValue({
    asOf: AS_OF,
    policies: [{ id: 1 }],
    monthlyPremium: { formatted: "ILS 200" },
  });
  mocks.plannedFact.mockReturnValue({
    asOf: AS_OF,
    plannedCount: 2,
    upcoming: { formatted: "ILS 300" },
  });
  mocks.insightsFact.mockReturnValue({
    asOf: AS_OF,
    monthTotal: { formatted: "ILS 4000" },
    anomalies: [{ id: 1 }],
  });
  mocks.syncFact.mockReturnValue({
    asOf: AS_OF,
    credentials: [{ status: "error" }, { status: "ok" }],
  });
  mocks.categoriesFact.mockReturnValue({ asOf: AS_OF, categories: [{ id: 1 }, { id: 2 }] });
  mocks.rulesFact.mockReturnValue({ asOf: AS_OF, rules: [{ id: 1 }] });
  mocks.readMemory.mockReturnValue([{ id: 1 }]);
  mocks.addMemory.mockReturnValue({ id: 1 });
  mocks.deleteMemory.mockReturnValue(true);
  mocks.getAssetsPayload.mockReturnValue({ totals: { liquidNetWorth: 50000 } });
  mocks.getMonthlyAverages.mockReturnValue({ monthlyIncome: 20000, monthlyExpenses: 15000 });
});

const simpleTools = [
  "accounts.list",
  "transactions.search",
  "income.summary",
  "budgets.status",
  "goals.list",
  "recurring.list",
  "fees.summary",
  "netWorth.summary",
  "pension.summary",
  "insurance.summary",
  "planned.list",
  "insights.summary",
  "sync.status",
  "categories.list",
  "rules.list",
];

describe("runTool locale coverage", () => {
  it.each(simpleTools)("%s produces localized summaries in every locale", async (name) => {
    for (const locale of locales) {
      const result = await call(name, locale);
      expect(result.tool).toBe(name);
      expect(result.summary.length).toBeGreaterThan(0);
    }
  });

  it("handles forecast and cash summaries in every locale", async () => {
    for (const locale of locales) {
      for (const missing of [false, true]) {
        mocks.state.cashMissing = missing;
        mocks.state.forecastMissing = missing;
        expect((await call("cash.toPayday", locale)).summary.length).toBeGreaterThan(0);
        expect((await call("forecast.balance", locale)).summary.length).toBeGreaterThan(0);
      }
    }
  });

  it("handles spending summaries in every locale and period branch", async () => {
    for (const locale of locales) {
      const plain = await call("spending.summary", locale);
      expect(plain.summary.length).toBeGreaterThan(0);

      const scoped = await call("spending.summary", locale, { category: "Food" });
      expect(scoped.summary.length).toBeGreaterThan(0);

      const withDays = await call("spending.summary", locale, { days: 10 });
      expect(withDays.summary).toContain("2026-11-18..2026-11-27");

      const past = await call("spending.summary", locale, {
        from: "2026-10-01",
        to: "2026-10-31",
        compareToPrevious: true,
      });
      expect(past.data).toMatchObject({ previous: { asOf: AS_OF } });

      const future = await call("spending.summary", locale, {
        from: "2026-12-01",
        to: "2026-12-31",
      });
      expect(future.summary.length).toBeGreaterThan(0);

      const pastTo = await call("spending.summary", locale, {
        from: "2026-10-01",
        to: "2026-10-15",
      });
      expect(pastTo.summary.length).toBeGreaterThan(0);
    }
  });

  it("searches knowledge in every locale", async () => {
    for (const locale of locales) {
      const result = await call("knowledge.search", locale, { query: "emergency fund", limit: 4 });
      expect(result.summary.length).toBeGreaterThan(0);
      expect((result.data as { entries: unknown[] }).entries.length).toBeGreaterThan(0);
    }
  });

  it("runs calculators and retirement defaults in every locale", async () => {
    for (const locale of locales) {
      const result = await call("calculator.run", locale, {
        name: "emergency_fund",
        monthlyExpenses: 10_000,
      });
      expect(result.summary.length).toBeGreaterThan(0);

      const auto = await call("calculator.run", locale, {
        name: "retirement_gap",
        monthlySpend: 10_000,
      });
      expect(auto.data).toMatchObject({ asOf: expect.any(String) });
      expect(mocks.getAssetsPayload).toHaveBeenCalled();
      expect(mocks.getMonthlyAverages).toHaveBeenCalled();

      const savingOnly = await call("calculator.run", locale, {
        name: "retirement_gap",
        monthlySpend: 10_000,
        monthlySaving: 1000,
      });
      expect(savingOnly.summary.length).toBeGreaterThan(0);

      const savingsOnly = await call("calculator.run", locale, {
        name: "retirement_gap",
        monthlySpend: 10_000,
        currentSavings: 1000,
      });
      expect(savingsOnly.summary.length).toBeGreaterThan(0);
    }
  });

  it("handles memory tools in every locale", async () => {
    for (const locale of locales) {
      expect((await call("memory.read", locale)).summary.length).toBeGreaterThan(0);
      expect((await call("memory.read", locale, { kind: "goal" })).summary.length).toBeGreaterThan(
        0,
      );
      expect(
        (
          await call("memory.write", locale, {
            kind: "goal",
            key: "house",
            value: { target: 1 },
          })
        ).summary.length,
      ).toBeGreaterThan(0);
      expect(
        (
          await call("memory.write", locale, {
            kind: "goal",
            key: "house",
            value: { target: 1 },
            expiresAt: "2027-01-01T00:00:00.000Z",
          })
        ).summary.length,
      ).toBeGreaterThan(0);
      expect((await call("memory.delete", locale, { id: 1 })).summary.length).toBeGreaterThan(0);
    }
  });

  it("rejects unknown tools, bad arguments and bad output", async () => {
    await expect(call("missing.tool", "en")).rejects.toMatchObject({ code: "unknown_tool" });
    await expect(call("calculator.run", "en", {})).rejects.toMatchObject({
      code: "bad_tool_arguments",
    });
    mocks.accountsFact.mockReturnValueOnce({ totalBank: { formatted: "ILS 1" } });
    await expect(call("accounts.list", "en")).rejects.toMatchObject({ code: "bad_tool_output" });
  });

  it("lists all tool names", () => {
    expect(availableToolNames()).toContain("calculator.run");
  });
});
