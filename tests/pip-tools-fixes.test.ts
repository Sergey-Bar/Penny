import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, AssetsPayload } from "@/lib/types";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;

beforeAll(async () => {
  pg = await createTestDatabase("penny_pip_tools_fixes");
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

const mocks = vi.hoisted(() => ({
  getAssetsPayload: vi.fn(),
  getMonthlyAverages: vi.fn(),
  spendingFact: vi.fn(),
}));

vi.mock("@/server/markets/portfolio", () => ({ getAssetsPayload: mocks.getAssetsPayload }));
vi.mock("@/server/db/queries/fi", () => ({ getMonthlyAverages: mocks.getMonthlyAverages }));
vi.mock("@/server/pip/facts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/pip/facts")>()),
  // Calendar months, so the test does not depend on a workspace's month start day.
  currentBudgetPeriod: (_ws: number, day: string) => {
    const [y, m] = day.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const key = day.slice(0, 7);
    return { from: `${key}-01`, to: `${key}-${last}`, label: key };
  },
  spendingFact: mocks.spendingFact,
}));

import { runTool } from "@/server/pip/tools";

function asset(partial: Partial<Asset>): Asset {
  return {
    id: 1,
    name: "x",
    type: "other",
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
    isLiability: false,
    value: null,
    valueIls: null,
    gainIls: null,
    quote: null,
    ...partial,
  };
}

const payload: AssetsPayload = {
  assets: [
    // 100 AAPL bought for $15,000, now worth ₪60,000 at the live price and rate.
    asset({
      id: 1,
      name: "AAPL",
      type: "stock",
      symbol: "AAPL",
      quantity: 100,
      currency: "USD",
      costBasis: 15_000,
      valueIls: 60_000,
      gainIls: 4_000,
    }),
    // A pension with a 6% deposit fee and a 0.2% balance fee.
    asset({
      id: 2,
      name: "Pension",
      type: "pension",
      manualValue: 500_000,
      valueIls: 500_000,
      liquid: false,
      feeDeposit: 6,
      feeBalance: 0.2,
      monthlyDeposit: 1_000,
    }),
    asset({ id: -3, name: "Bank", type: "cash", valueIls: 10_000, source: "bank" }),
    asset({ id: 4, name: "Loan", type: "loan", valueIls: 20_000, isLiability: true }),
  ],
  totals: {
    assets: 570_000,
    liquid: 70_000,
    liabilities: 20_000,
    deferredTax: 1_000,
    netWorth: 549_000,
    liquidNetWorth: 49_000,
  },
  history: [],
  benchmarks: [],
};

const context = (today = "2026-12-05") => ({
  workspaceId: 1,
  profileId: null,
  locale: "en" as const,
  today,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAssetsPayload.mockResolvedValue(payload);
  mocks.getMonthlyAverages.mockReturnValue({
    monthlyIncome: 20_000,
    monthlyExpenses: 15_000,
    monthsOfData: 12,
  });
  mocks.spendingFact.mockImplementation(
    (_ws: number, _locale: string, from: string, to: string, label: string) => ({
      asOf: "2026-12-05T00:00:00.000Z",
      scope: null,
      spent: { amount: 1, formatted: "₪1" },
      income: { amount: 1, formatted: "₪1" },
      period: { from, to, label },
    }),
  );
});

describe("spending.summary compares like for like", () => {
  it("counts the running month to today and compares the same days of the previous month", async () => {
    const result = await runTool("spending.summary", context(), { compareToPrevious: true });
    expect(result.summary).toContain("between Dec 1 and Dec 5");
    expect(mocks.spendingFact.mock.calls.map((c) => [c[2], c[3]])).toEqual([
      ["2026-12-01", "2026-12-05"],
      ["2026-11-01", "2026-11-05"],
    ]);
  });

  it("counts a day window back from today and leaves a finished period alone", async () => {
    await runTool("spending.summary", context("2026-11-27"), {
      days: 10,
      compareToPrevious: true,
    });
    expect(mocks.spendingFact.mock.calls.map((c) => [c[2], c[3]])).toEqual([
      ["2026-11-18", "2026-11-27"],
      ["2026-11-08", "2026-11-17"],
    ]);
    mocks.spendingFact.mockClear();
    await runTool("spending.summary", context(), { from: "2026-10-01", to: "2026-10-31" });
    expect(mocks.spendingFact.mock.calls[0].slice(2, 4)).toEqual(["2026-10-01", "2026-10-31"]);
  });
});

describe("wealth tools use the Wealth page payload", () => {
  it("reports net worth from the payload totals, with live prices and bank balances", async () => {
    const result = await runTool("netWorth.summary", context(), {});
    expect(result.data).toMatchObject({
      assets: { amount: 570_000 },
      liabilities: { amount: 20_000 },
      deferredTax: { amount: 1_000 },
      netWorth: { amount: 549_000 },
      liquid: { amount: 70_000 },
    });
    const byType = (result.data as { byType: { type: string; amount: { amount: number } }[] })
      .byType;
    expect(byType.find((t) => t.type === "stock")?.amount.amount).toBe(60_000);
    expect(byType.find((t) => t.type === "cash")?.amount.amount).toBe(10_000);
  });

  it("applies a deposit fee to deposits, not to the balance", async () => {
    const fees = await runTool("fees.summary", context(), {});
    // 0.2% of ₪500,000 + 6% of ₪12,000 deposited a year = ₪1,000 + ₪720.
    expect(fees.data).toMatchObject({
      yearlyFundFee: { amount: 1_720 },
      fundFees: [{ name: "Pension", feePercent: 0.2, depositFeePercent: 6 }],
    });
    const pension = await runTool("pension.summary", context(), {});
    expect(pension.data).toMatchObject({
      value: { amount: 500_000 },
      products: [{ feePercent: 0.2, depositFeePercent: 6 }],
    });
  });
});

describe("retirement_gap uses the household's savings", () => {
  it("fills savings and monthly saving when neither is given", async () => {
    const result = await runTool("calculator.run", context(), {
      name: "retirement_gap",
      monthlySpend: 12_000,
    });
    expect(result.data).toMatchObject({
      inputs: { currentSavings: 49_000, monthlySaving: 5_000 },
    });
  });

  it("keeps values the caller gave", async () => {
    const result = await runTool("calculator.run", context(), {
      name: "retirement_gap",
      monthlySpend: 12_000,
      currentSavings: 100_000,
    });
    expect(result.data).toMatchObject({ inputs: { currentSavings: 100_000, monthlySaving: 0 } });
    expect(mocks.getAssetsPayload).not.toHaveBeenCalled();
  });
});
