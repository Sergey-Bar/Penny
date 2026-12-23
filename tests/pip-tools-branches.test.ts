import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PipLocale } from "@/lib/pip";

const mocks = vi.hoisted(() => {
  const state = {
    cashMissing: false,
    forecastMissing: false,
    accountsMissingAsOf: false,
  };
  return {
    state,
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
  };
});

vi.mock("server-only", () => ({}));
vi.mock("@/server/pip/facts", () => ({
  money: (amount: number) => ({
    amount,
    minor: Math.round(amount * 100),
    currency: "ILS",
    formatted: `₪${amount}`,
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

import { availableToolNames, runTool } from "@/server/pip/tools";
import { expectTranslated } from "./locale-text";

const AS_OF = "2026-11-27T00:00:00.000Z";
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
  mocks.state.accountsMissingAsOf = false;

  mocks.accountsFact.mockImplementation(() =>
    mocks.state.accountsMissingAsOf
      ? { totalBank: { formatted: "₪1,000" } }
      : { asOf: AS_OF, totalBank: { formatted: "₪1,000" } },
  );
  mocks.transactionSearchFact.mockReturnValue({
    asOf: AS_OF,
    total: 2,
    transactions: [{ id: 1 }, { id: 2 }],
  });
  mocks.currentBudgetPeriod.mockReturnValue({
    from: "2026-11-01",
    to: "2026-11-30",
    label: "2026-11",
  });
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
      spent: { formatted: "₪100", amount: 100 },
      income: { formatted: "₪250", amount: 250 },
      period: { from, to, label },
      categories: [],
      merchants: [],
    }),
  );
  mocks.incomeFact.mockReturnValue({
    asOf: AS_OF,
    averageMonthly: { formatted: "₪9,000" },
    stability: 0.85,
  });
  mocks.budgetFact.mockReturnValue({
    asOf: AS_OF,
    planned: { formatted: "₪5,000" },
    spent: { formatted: "₪2,000" },
    remaining: { formatted: "₪3,000" },
  });
  mocks.cashFact.mockImplementation(() =>
    mocks.state.cashMissing
      ? { asOf: AS_OF, safeToSpend: null }
      : {
          asOf: AS_OF,
          safeToSpend: { formatted: "₪400" },
          until: "2026-11-28",
          daysLeft: 3,
        },
  );
  mocks.forecastFact.mockImplementation(() =>
    mocks.state.forecastMissing
      ? { asOf: AS_OF, low: null }
      : { asOf: AS_OF, low: { amount: { formatted: "₪100" }, date: "2026-11-20" } },
  );
  mocks.goalsFact.mockReturnValue({
    asOf: AS_OF,
    goals: [{ id: 1 }, { id: 2 }],
    totalSaved: { formatted: "₪1,000" },
    totalTarget: { formatted: "₪5,000" },
  });
  mocks.recurringFact.mockReturnValue({
    asOf: AS_OF,
    items: [{ merchant: "A" }],
    monthlyTotal: { formatted: "₪50" },
  });
  mocks.feesFact.mockReturnValue({ asOf: AS_OF, last12Months: { formatted: "₪120" } });
  mocks.netWorthFact.mockReturnValue({
    asOf: AS_OF,
    netWorth: { formatted: "₪100,000" },
    illiquidShare: 0.25,
  });
  mocks.pensionFact.mockReturnValue({
    asOf: AS_OF,
    value: { formatted: "₪200,000" },
    monthlyDeposits: { formatted: "₪1,500" },
  });
  mocks.insuranceFact.mockReturnValue({
    asOf: AS_OF,
    policies: [{ id: 1 }],
    monthlyPremium: { formatted: "₪200" },
  });
  mocks.plannedFact.mockReturnValue({
    asOf: AS_OF,
    plannedCount: 2,
    upcoming: { formatted: "₪300" },
  });
  mocks.insightsFact.mockReturnValue({
    asOf: AS_OF,
    monthTotal: { formatted: "₪4,000" },
    anomalies: [{ id: 1 }],
  });
  mocks.syncFact.mockReturnValue({
    asOf: AS_OF,
    credentials: [{ status: "ok" }, { status: "error" }],
  });
  mocks.categoriesFact.mockReturnValue({ asOf: AS_OF, categories: [{ id: 1 }, { id: 2 }] });
  mocks.rulesFact.mockReturnValue({ asOf: AS_OF, rules: [{ id: 1 }] });
  mocks.readMemory.mockReturnValue([{ id: 1 }]);
  mocks.addMemory.mockReturnValue({ id: 1 });
  mocks.deleteMemory.mockReturnValue(true);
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

describe("Pip read tools", () => {
  it.each(simpleTools)("%s runs in both locales", async (name) => {
    const english = await call(name, "en");
    expect(english).toMatchObject({ tool: name, riskTier: "read" });
    expect(english.summary.length).toBeGreaterThan(0);
    expect(english.evidence.id).toMatch(new RegExp(`^ev:${name.replace(".", "\\.")}:`));

    const hebrew = await call(name, "he");
    expect(hebrew.summary.length).toBeGreaterThan(0);
  });

  it("lists every read and memory tool", () => {
    expect(availableToolNames()).toEqual(
      expect.arrayContaining([
        "accounts.list",
        "transactions.search",
        "spending.summary",
        "calculator.run",
        "memory.read",
        "memory.write",
        "memory.delete",
      ]),
    );
  });
});

describe("spending.summary", () => {
  it("uses the current budget period and both locale summaries", async () => {
    const english = await call("spending.summary", "en");
    expect(english.summary).toBe("Spending was ₪100 and income was ₪250 between Nov 1 and Nov 27");
    const hebrew = await call("spending.summary", "he");
    expect(hebrew.summary).toBe("בין 1 ל-27 בנובמבר יצאו ₪100 ונכנסו ₪250");
  });

  it("drops the period name for a category scope in both locales", async () => {
    const english = await call("spending.summary", "en", { category: "Food" });
    expect(english.summary).toBe("Spending on Food was ₪100 between Nov 1 and Nov 27");
    const hebrew = await call("spending.summary", "he", { category: "Food" });
    expect(hebrew.summary).toBe("על Food בין 1 ל-27 בנובמבר יצאו ₪100");
    expect(english.data).toMatchObject({ scope: "Food", previous: null });
  });

  it("derives the period from a day count and compares to the previous period", async () => {
    const days = await call("spending.summary", "en", { days: 10 });
    // The last 10 days up to today, never a window that ends in the future.
    expect(days.summary).toContain("between Nov 18 and Nov 27");

    const explicit = await call("spending.summary", "en", {
      from: "2026-10-01",
      to: "2026-10-31",
      compareToPrevious: true,
    });
    expect(explicit.summary).toContain("between Oct 1 and Oct 31");
    expect(explicit.data).toMatchObject({ previous: { asOf: AS_OF } });
    expect(mocks.spendingFact).toHaveBeenCalledTimes(3);
  });
});

describe("cash and forecast tools", () => {
  it("explains missing cash in both locales", async () => {
    mocks.state.cashMissing = true;
    expect((await call("cash.toPayday", "en")).summary).toBe("No synced bank balance");
    expect((await call("cash.toPayday", "he")).summary).toBe("אין יתרת בנק מסונכרנת");
  });

  it("explains available cash in both locales", async () => {
    expect((await call("cash.toPayday", "en")).summary).toBe(
      "₪400 available until November 28, 3 days away",
    );
    expect((await call("cash.toPayday", "he")).summary).toBe(
      "₪400 פנויים עד 28 בנובמבר, עוד 3 ימים",
    );
  });

  it("explains a missing forecast in both locales", async () => {
    mocks.state.forecastMissing = true;
    expect((await call("forecast.balance", "en")).summary).toBe("Not enough data for a forecast");
    expect((await call("forecast.balance", "he")).summary).toBe("אין מספיק נתונים לתחזית");
  });

  it("explains the low point in both locales", async () => {
    expect((await call("forecast.balance", "en")).summary).toBe("Low point ₪100 on November 20");
    expect((await call("forecast.balance", "he")).summary).toBe("הנקודה הנמוכה ₪100 ב-20 בנובמבר");
  });
});

describe("knowledge, calculator and memory tools", () => {
  it("searches the knowledge seed in both locales", async () => {
    const english = await call("knowledge.search", "en", { query: "emergency fund", limit: 2 });
    expect(english.summary).toBe("2 knowledge sources found");
    expect(english.evidence.sourceIds?.length).toBe(2);
    const hebrew = await call("knowledge.search", "he", { query: "פנסיה דמי ניהול" });
    expect(hebrew.summary).toContain("מקורות ידע נמצאו");
  });

  it("runs a calculator in both locales", async () => {
    const english = await call("calculator.run", "en", {
      name: "emergency_fund",
      monthlyExpenses: 10_000,
    });
    expect(english.summary).toBe("Calculator emergency_fund was run");
    expect(english.data).toMatchObject({ name: "emergency_fund" });
    expect(english.evidence.sourceIds).toEqual(["calculator:emergency_fund@v1"]);

    const hebrew = await call("calculator.run", "he", {
      name: "emergency_fund",
      monthlyExpenses: 10_000,
    });
    expect(hebrew.summary).toBe("הופעל מחשבון emergency_fund");
  });

  it("reads memories with and without a kind in both locales", async () => {
    const filtered = await call("memory.read", "en", { kind: "goal" });
    expect(filtered.summary).toBe("1 memories");
    expect(mocks.readMemory).toHaveBeenCalledWith(1, null, "goal");
    const all = await call("memory.read", "he");
    expect(all.summary).toBe("1 זיכרונות");
    expect(mocks.readMemory).toHaveBeenCalledWith(1, null, undefined);
  });

  it("writes memories with and without an expiry in both locales", async () => {
    const withExpiry = await call("memory.write", "en", {
      kind: "goal",
      key: "house",
      value: { target: 1 },
      expiresAt: "2027-01-01T00:00:00.000Z",
    });
    expect(withExpiry.summary).toBe("Saved to memory");
    expect(mocks.addMemory).toHaveBeenCalledWith(
      expect.objectContaining({ expiresAt: "2027-01-01T00:00:00.000Z", confidence: 1 }),
    );

    const withoutExpiry = await call("memory.write", "he", {
      kind: "preference",
      key: "currency",
      value: "ILS",
    });
    expect(withoutExpiry.summary).toBe("נשמר בזיכרון");
    expect(mocks.addMemory).toHaveBeenLastCalledWith(
      expect.objectContaining({ expiresAt: null, confidence: 1 }),
    );
  });

  it("deletes a memory and reports both outcomes in both locales", async () => {
    const deleted = await call("memory.delete", "en", { id: 3 });
    expect(deleted.summary).toBe("Memory deleted");
    expect(deleted.data).toMatchObject({ deleted: true });

    mocks.deleteMemory.mockReturnValue(false);
    const missing = await call("memory.delete", "he", { id: 4 });
    expect(missing.summary).toBe("הזיכרון נמחק");
    expect(missing.data).toMatchObject({ deleted: false });
  });
});

describe("tool validation", () => {
  it("rejects unknown tools", async () => {
    await expect(call("nope.tool", "en")).rejects.toMatchObject({ code: "unknown_tool" });
  });

  it("rejects invalid arguments with issue details", async () => {
    await expect(call("transactions.search", "en", { limit: 0 })).rejects.toMatchObject({
      code: "bad_tool_arguments",
      details: expect.any(Array),
    });
    await expect(call("memory.write", "en", { kind: "unknown", key: "x" })).rejects.toMatchObject({
      code: "bad_tool_arguments",
    });
  });

  it("rejects a tool whose output misses its schema", async () => {
    mocks.state.accountsMissingAsOf = true;
    await expect(call("accounts.list", "en")).rejects.toMatchObject({
      code: "bad_tool_output",
    });
  });
});

describe("tool summaries in French and Russian", () => {
  const inputs: [string, unknown][] = [
    ...simpleTools.map((name): [string, unknown] => [name, {}]),
    ["spending.summary", {}],
    ["spending.summary", { category: "Food" }],
    ["cash.toPayday", {}],
    ["forecast.balance", {}],
    ["knowledge.search", { query: "emergency fund" }],
    ["calculator.run", { name: "emergency_fund", monthlyExpenses: 10_000 }],
    ["memory.read", {}],
    ["memory.write", { kind: "preference", key: "currency", value: "ILS" }],
    ["memory.delete", { id: 3 }],
  ];
  describe.each(["fr", "ru"] as const)("%s", (locale) => {
    it.each(inputs)("%s %j", async (name, input) => {
      const english = await call(name, "en", input);
      expectTranslated((await call(name, locale, input)).summary, english.summary, locale);
    });

    it("explains missing cash and a missing forecast", async () => {
      mocks.state.cashMissing = true;
      mocks.state.forecastMissing = true;
      for (const name of ["cash.toPayday", "forecast.balance"])
        expectTranslated(
          (await call(name, locale)).summary,
          (await call(name, "en")).summary,
          locale,
        );
    });
  });
});
