import { describe, expect, it } from "vitest";
import {
  capitalGains,
  dividends,
  monthlyIncomeTax,
  nationalInsuranceEmployee,
  netSalary,
  rentalTax,
  selfEmployedBreakdown,
  taxCenter,
  taxPack,
  TAX_PACKS,
} from "@penny/core/tax";
import { IL } from "@penny/core/il";
import {
  annuityFactor,
  monthlyAnnuity,
  projectPension,
  projectStudyFund,
  retirementIncome,
  severanceEstimate,
} from "@penny/core/pension";
import { monteCarlo } from "@penny/core/monte-carlo";
import { dailyAnalytics, toDailyTransactions } from "@penny/core/daily-analytics";
import { money } from "@penny/core/money";
import { safeToSpend } from "@penny/core/safe-to-spend";
import { darkGlass, glassCssVariables, glassSurfaceCss, lightGlass } from "@penny/design/glass";
import { contrastRatio, meetsWcag } from "@penny/design/contrast";

describe("Israeli tax 2026", () => {
  it("uses the published monthly brackets", () => {
    expect(IL.taxBracketsMonthly.map(([upTo]) => upTo)).toEqual([
      7_010,
      10_060,
      19_000,
      25_100,
      46_690,
      60_130,
      Infinity,
    ]);
    expect(monthlyIncomeTax(20_000)).toBe(3_226);
    expect(monthlyIncomeTax(100_000)).toBeGreaterThan(monthlyIncomeTax(20_000));
  });

  it("turns a salary into a net breakdown before savings", () => {
    const result = netSalary({
      grossMonthly: 20_000,
      creditPoints: 2.25,
      pensionPct: 6,
      studyPct: 2.5,
    });
    expect(result.incomeTax).toBe(2_443.85);
    expect(result.nationalInsurance).toBe(1_825.46);
    expect(result.credits).toBe(544.5);
    expect(result.pensionCredit).toBe(237.65);
    expect(result.netMonthly).toBe(14_030.69);
    expect(result.effectiveTaxRate).toBeCloseTo(21.35, 1);
  });

  it("caps National Insurance at the 2026 ceiling", () => {
    expect(nationalInsuranceEmployee(IL.bituach.ceiling)).toBe(5_708.91);
    expect(nationalInsuranceEmployee(IL.bituach.ceiling * 2)).toBe(5_708.91);
  });

  it("applies capital-gains base tax and surtax once", () => {
    const result = capitalGains(100_000, 700_000);
    expect(result.baseTax).toBe(25_000);
    expect(result.surtax).toBe(2_353.2);
    expect(result.totalTax).toBe(27_353.2);
    expect(result.net).toBe(72_646.8);
    expect(dividends(50_000).totalTax).toBe(12_500);
    expect(rentalTax({ grossMonthly: 6_000 }).monthlyTax).toBe(600);
  });

  it("estimates self-employment tax without pretending it is a return", () => {
    const result = selfEmployedBreakdown({ profitMonthly: 20_000, creditPoints: 2.25 });
    expect(result.incomeTax).toBeGreaterThan(0);
    expect(result.nationalInsurance).toBeGreaterThan(0);
    expect(result.mandatoryPension).toBeGreaterThan(1_000);
    expect(result.netMonthly).toBeLessThan(20_000);
  });

  it("aggregates salary, rent, self-employment and capital income", () => {
    const result = taxCenter({
      salary: { grossMonthly: 20_000, creditPoints: 2.25 },
      selfEmployment: { profitMonthly: 5_000, months: 12 },
      rental: { grossMonthly: 6_000, track: "flat" },
      capitalGains: { proceeds: 120_000, costBasis: 20_000 },
      dividends: 10_000,
    });
    expect(result.grossAnnual).toBeGreaterThan(300_000);
    expect(result.totalTax).toBeGreaterThan(result.incomeTax);
    expect(result.netAnnual).toBeLessThan(result.grossAnnual);
    expect(result.effectiveRate).toBeGreaterThan(0);
  });

  it("applies surtax once across combined capital gains and dividends", () => {
    const combined = taxCenter({
      capitalGains: { proceeds: 500_000, costBasis: 0 },
      dividends: 500_000,
    });
    expect(combined.capitalTax).toBeCloseTo(
      500_000 * 0.25 + 500_000 * 0.25 + (1_000_000 - IL.surtax.thresholdAnnual) * IL.surtax.rate,
      2,
    );

    const near = taxCenter({
      otherAnnualIncome: 700_000,
      capitalGains: { proceeds: 100_000, costBasis: 0 },
      dividends: 100_000,
    });
    expect(near.capitalTax).toBeCloseTo(
      100_000 * 0.25 +
        100_000 * 0.25 +
        (200_000 - (IL.surtax.thresholdAnnual - 700_000)) * IL.surtax.rate,
      2,
    );
  });
});

describe("tax pack 2026/2027", () => {
  it("dates both packs and marks 2027 as carried forward, not invented", () => {
    expect(TAX_PACKS[2026]).toMatchObject({
      year: 2026,
      basis: "published",
      provisional: false,
    });
    expect(TAX_PACKS[2026].checkedOn).toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
    const p2027 = taxPack(2027);
    expect(p2027).toMatchObject({ year: 2027, basis: "carried-forward", provisional: true });
    expect(p2027.source).toContain("carried forward");
    expect(p2027.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect([...p2027.brackets]).toEqual([...TAX_PACKS[2026].brackets]);
    expect(p2027.surtaxThresholdAnnual).toBe(TAX_PACKS[2026].surtaxThresholdAnnual);
  });

  it("applies the 30% substantial-shareholder track to gains and dividends", () => {
    expect(capitalGains(100_000, 0).baseTax).toBe(25_000);
    expect(capitalGains(100_000, 0, { substantialShareholder: true }).baseTax).toBe(30_000);
    expect(dividends(100_000, 0).baseTax).toBe(25_000);
    expect(dividends(100_000, 0, { substantialShareholder: true }).baseTax).toBe(30_000);
    const center = taxCenter({
      salary: { grossMonthly: 30_000 },
      capitalGains: { proceeds: 200_000, costBasis: 100_000, substantialShareholder: true },
      dividends: 50_000,
      substantialShareholder: true,
    });
    expect(center.capitalTax).toBeGreaterThan(40_000);
  });

  it("returns a tax year, a monthly reserve and a forms checklist", () => {
    const result = taxCenter({
      salary: { grossMonthly: 20_000 },
      selfEmployment: { profitMonthly: 5_000 },
      capitalGains: { proceeds: 120_000, costBasis: 20_000 },
      dividends: 10_000,
      taxYear: 2027,
    });
    expect(result.taxYear).toBe(2027);
    expect(result.taxPack.provisional).toBe(true);
    expect(result.monthlyTaxReserve).toBeCloseTo(result.totalTax / 12, 2);
    expect(result.formsChecklist.map((item) => item.form)).toEqual(["135", "1320", "1325", "867"]);
    expect(result.formsChecklist.find((item) => item.form === "1320")?.relevant).toBe(true);
    expect(result.formsChecklist.find((item) => item.form === "867")?.relevant).toBe(false);
  });
});

describe("pension layer", () => {
  it("compounds contributions and charges the balance fee", () => {
    const zeroReturn = projectPension({
      currentBalance: 100_000,
      employeeMonthly: 1_000,
      employerMonthly: 1_000,
      annualReturnPct: 0,
      annualFeePct: 0,
      years: 1,
    });
    expect(zeroReturn.balance).toBe(124_000);
    expect(zeroReturn.contributions).toBe(24_000);

    const withReturn = projectPension({
      currentBalance: 100_000,
      employeeMonthly: 1_000,
      employerMonthly: 1_000,
      annualReturnPct: 6,
      annualFeePct: 0.5,
      years: 20,
    });
    expect(withReturn.balance).toBeGreaterThan(zeroReturn.balance);
    expect(withReturn.growth).toBeGreaterThan(0);
  });

  it("prices a simple annuity", () => {
    expect(annuityFactor(10, 0)).toBe(120);
    expect(monthlyAnnuity(120_000, 10, 0)).toBe(1_000);
  });

  it("applies the severance exemption caps", () => {
    const result = severanceEstimate({
      amount: 300_000,
      lastMonthlySalary: 20_000,
      years: 5,
      taxRatePct: 40,
    });
    expect(result.cap).toBe(68_750);
    expect(result.exempt).toBe(68_750);
    expect(result.taxable).toBe(231_250);
    expect(result.tax).toBe(92_500);
    expect(result.net).toBe(207_500);
  });

  it("keeps the study-fund six-year rule and retirement gap explicit", () => {
    const fund = projectStudyFund({
      currentBalance: 20_000,
      monthlyDeposit: 1_000,
      annualReturnPct: 4,
      years: 6,
    });
    expect(fund.liquidInYears).toBe(6);
    expect(fund.balance).toBeGreaterThan(80_000);

    const income = retirementIncome({
      pensionBalance: 1_200_000,
      annuityYears: 20,
      annualReturnPct: 4,
      desiredMonthly: 12_000,
    });
    expect(income.totalMonthly).toBeGreaterThan(0);
    expect(income.gapMonthly).toBeGreaterThan(0);
    expect(income.fundedPct).toBeLessThan(100);
  });
});

describe("safe to spend", () => {
  it("protects commitments, the buffer and goals before dividing by days", () => {
    const result = safeToSpend({
      income: money("ILS", 1_000_000n),
      committed: money("ILS", 400_000n),
      buffer: money("ILS", 100_000n),
      goals: money("ILS", 200_000n),
      daysRemaining: 10,
    });
    expect(result.available.minor).toBe(300_000n);
    expect(result.perDay.minor).toBe(30_000n);
    expect(result.overspent).toBe(false);
  });

  it("returns zero instead of a negative spendable amount", () => {
    const result = safeToSpend({
      income: money("ILS", 500_000n),
      committed: money("ILS", 600_000n),
      buffer: money("ILS", 0n),
      goals: money("ILS", 0n),
      daysRemaining: 7,
    });
    expect(result.available.minor).toBe(0n);
    expect(result.perDay.minor).toBe(0n);
    expect(result.overspent).toBe(true);
  });

  it("rejects a zero-day window", () => {
    expect(() =>
      safeToSpend({
        income: money("ILS", 1n),
        committed: money("ILS", 0n),
        buffer: money("ILS", 0n),
        goals: money("ILS", 0n),
        daysRemaining: 0,
      }),
    ).toThrow(/positive integer/);
  });
});

describe("Monte Carlo", () => {
  it("is deterministic for a fixed seed", () => {
    const input = {
      initial: 100_000,
      monthlyContribution: 2_000,
      years: 20,
      expectedAnnualReturnPct: 6,
      annualVolatilityPct: 15,
      simulations: 1_000,
      seed: 7,
    };
    expect(monteCarlo(input)).toEqual(monteCarlo(input));
  });

  it("orders the percentiles and reports a real median", () => {
    const result = monteCarlo({
      initial: 100_000,
      monthlyContribution: 2_000,
      years: 20,
      expectedAnnualReturnPct: 6,
      annualVolatilityPct: 15,
      simulations: 2_000,
      seed: 7,
      goal: 1_000_000,
      inflationPct: 2.5,
    });
    expect(result.p10).toBeLessThanOrEqual(result.p50);
    expect(result.p50).toBeLessThanOrEqual(result.p90);
    expect(result.realP50).toBeLessThan(result.p50);
    expect(result.goalProbability).toBeGreaterThanOrEqual(0);
    expect(result.goalProbability).toBeLessThanOrEqual(1);
  });

  it("is exact when there is no return and no volatility", () => {
    const result = monteCarlo({
      initial: 10_000,
      monthlyContribution: 0,
      years: 1,
      expectedAnnualReturnPct: 0,
      annualVolatilityPct: 0,
      simulations: 100,
      seed: 1,
    });
    expect(result.p10).toBe(10_000);
    expect(result.p50).toBe(10_000);
    expect(result.p90).toBe(10_000);
  });
});

describe("daily analytics", () => {
  const result = dailyAnalytics({
    transactions: [
      { date: "2026-01-01", amount: 10_000, category: "Income" },
      { date: "2026-01-02", amount: -100, category: "Food", payee: "Shop" },
      { date: "2026-01-05", amount: -300, category: "Food", payee: "Shop" },
      { date: "2026-01-20", amount: -500, category: "Transport", payee: "Rail" },
    ],
    from: "2026-01-01",
    to: "2026-01-31",
    balance: 4_000,
  });

  it("fills every day and splits spend from income", () => {
    expect(result.days).toBe(31);
    expect(result.totalSpend).toBe(900);
    expect(result.totalIncome).toBe(10_000);
    expect(result.net).toBe(9_100);
    expect(result.averageDailySpend).toBeCloseTo(29.03, 2);
  });

  it("projects month end and keeps a runway", () => {
    expect(result.projectedMonthEnd).toBe(900);
    expect(result.runwayDays).toBeGreaterThan(0);
  });

  it("ranks categories and payees by spend", () => {
    expect(result.byCategory[0].label).toBe("Transport");
    expect(result.byCategory[0].amount).toBe(500);
    expect(result.byPayee[0].label).toBe("Rail");
    expect(result.anomalies.length).toBeGreaterThanOrEqual(0);
  });

  it("normalises signed ledger rows without double-negating expenses", () => {
    const mapped = toDailyTransactions([
      {
        date: new Date("2026-12-12T00:00:00.000Z"),
        chargedAmount: "-150.00",
        description: "Shop",
        categoryName: "Food",
        flowType: "expense",
      },
      {
        date: "2026-12-01",
        chargedAmount: "18500.00",
        description: "Salary",
        flowType: "income",
      },
      {
        date: "2026-12-04",
        chargedAmount: "-500.00",
        description: "Move",
        flowType: "transfer",
      },
    ]);
    expect(mapped.map((row) => row.amount)).toEqual([-150, 18_500, -500]);
    expect(mapped[0].date).toBe("2026-12-12");
    expect(mapped[2].excluded).toBe(true);
    const analytics = dailyAnalytics({
      transactions: mapped,
      from: "2026-12-01",
      to: "2026-12-12",
    });
    expect(analytics.totalSpend).toBe(150);
    expect(analytics.totalIncome).toBe(18_500);
  });
  it("rejects reversed ranges", () => {
    expect(() =>
      dailyAnalytics({ transactions: [], from: "2026-02-01", to: "2026-01-01" }),
    ).toThrow();
  });
});

describe("Penny Glass", () => {
  it("keeps text readable on the solid fallback", () => {
    expect(meetsWcag(contrastRatio(lightGlass.text, lightGlass.fallbackSurface))).toBe(true);
    expect(meetsWcag(contrastRatio(darkGlass.text, darkGlass.fallbackSurface))).toBe(true);
    expect(
      meetsWcag(contrastRatio(lightGlass.mutedText, lightGlass.fallbackSurface), "AA", true),
    ).toBe(true);
  });

  it("emits the variables and a safe fallback declaration", () => {
    const css = glassCssVariables("light");
    expect(css).toContain("--glass-fallback:");
    expect(css).toContain("--glass-blur: 18px");
    const surface = glassSurfaceCss("dark");
    expect(surface.indexOf("background: #18201d")).toBeLessThan(
      surface.indexOf("background: rgba(24, 32, 29"),
    );
    expect(surface).toContain("backdrop-filter: blur(20px)");
  });
});
