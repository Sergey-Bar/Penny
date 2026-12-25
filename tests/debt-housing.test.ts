import { describe, expect, it } from "vitest";
import {
  creditUtilization,
  debtReconciliation,
  debtSummary,
  installmentPlan,
  monthlyPayment,
  payoffOrder,
  refinanceComparison,
  totalInterest,
  weightedApr,
  creditScoreBand,
  debtToIncome,
  emergencyCoverage,
  incomeShock,
  type Debt,
} from "@/lib/debt";
import {
  PURCHASE_TAX_2026,
  affordability,
  cashToClose,
  closingCosts,
  loanFromPayment,
  mortgageMetrics,
  mortgageMix,
  ownershipCosts,
  prepayVsInvest,
  purchaseTax,
  rentalYield,
  saleProceeds,
} from "@/lib/housing";

const debt = (over: Partial<Debt>): Debt => ({
  id: 1,
  name: "Debt",
  kind: "loan",
  balance: 10_000,
  apr: 10,
  ...over,
});

describe("debt cockpit", () => {
  it("weights the cost across card, overdraft and mortgage balances", () => {
    const debts = [
      debt({ id: 1, kind: "card", balance: 10_000, apr: 18 }),
      debt({ id: 2, kind: "overdraft", balance: 5_000, apr: 12 }),
      debt({ id: 3, kind: "mortgage", balance: 500_000, apr: 4.5 }),
    ];
    expect(weightedApr(debts)).toBeCloseTo((10_000 * 18 + 5_000 * 12 + 500_000 * 4.5) / 515_000, 2);
    const summary = debtSummary(debts);
    expect(summary.total).toBe(515_000);
    expect(summary.byKind.mortgage).toBe(500_000);
    expect(summary.highestApr?.id).toBe(1);
    expect(summary.count).toBe(3);
  });

  it("calculates card utilization and tolerates a card with no limit", () => {
    const out = creditUtilization([
      debt({ kind: "card", balance: 2_000, creditLimit: 10_000 }),
      debt({ kind: "card", balance: 3_000, creditLimit: 20_000 }),
      debt({ kind: "card", balance: 1_000, creditLimit: null }),
      debt({ kind: "loan", balance: 99_000, creditLimit: 100_000 }),
    ]);
    expect(out).toEqual({ used: 5_000, limit: 30_000, ratio: 16.67 });
    expect(creditUtilization([]).ratio).toBeNull();
  });

  it("orders debts by APR or by balance without calling either advice", () => {
    const debts = [
      debt({ id: "a", balance: 9_000, apr: 6 }),
      debt({ id: "b", balance: 1_000, apr: 18 }),
      debt({ id: "c", balance: 0, apr: 30 }),
    ];
    expect(payoffOrder(debts).map((entry) => entry.id)).toEqual(["b", "a"]);
    expect(payoffOrder(debts, "smallest_balance").map((entry) => entry.id)).toEqual(["b", "a"]);
  });

  it("computes a monthly payment, total interest and a refinance break-even", () => {
    expect(monthlyPayment(100_000, 6, 120)).toBeCloseTo(1_110.21, 2);
    expect(totalInterest(100_000, 6, 120)).toBeCloseTo(1_110.21 * 120 - 100_000, 0);
    const comparison = refinanceComparison({
      balance: 100_000,
      currentApr: 6,
      currentMonths: 120,
      nextApr: 4.5,
      nextMonths: 120,
      fees: 2_000,
    });
    expect(comparison.monthlySaving).toBeGreaterThan(0);
    expect(comparison.breakEvenMonths).not.toBeNull();
    expect(comparison.nextTotalInterest).toBeLessThan(comparison.currentTotalInterest);
  });

  it("prices an installment plan and reconciles a linked account", () => {
    expect(installmentPlan({ price: 12_000, downPayment: 2_000, months: 10 })).toMatchObject({
      principal: 10_000,
      monthly: 1_000,
      total: 10_000,
      markup: 0,
    });
    const total = installmentPlan({ price: 12_000, months: 12, fixedFee: 600 });
    expect(total.total).toBe(12_600);
    expect(total.markup).toBe(5);
    expect(debtReconciliation({ balance: 1_000 }, -1_000)).toEqual({
      difference: 0,
      matches: true,
    });
    expect(debtReconciliation({ balance: 1_000 }, null)).toEqual({
      difference: null,
      matches: false,
    });
  });
});

describe("purchase tax 2026", () => {
  it("uses the official first-home brackets", () => {
    expect(purchaseTax(1_500_000, "first").tax).toBe(0);
    expect(purchaseTax(2_500_000, "first").tax).toBeCloseTo(20_538.33, 2);
    expect(purchaseTax(2_500_000, "first").effectiveRate).toBeCloseTo(0.82, 2);
    expect(purchaseTax(3_000_000, "first").tax).toBeCloseTo(45_538.33, 2);
    expect(purchaseTax(4_000_000, "first").tax).toBeCloseTo(95_538.33, 2);
  });

  it("charges an additional home from the first shekel and an immigrant 0.5%", () => {
    expect(purchaseTax(2_500_000, "additional").tax).toBe(200_000);
    expect(purchaseTax(3_000_000, "additional").tax).toBe(240_000);
    expect(purchaseTax(3_000_000, "immigrant").tax).toBeCloseTo(5_106.28, 2);
    expect(purchaseTax(1_000_000, "non_residential").tax).toBe(60_000);
    expect(PURCHASE_TAX_2026.first.year).toBe(2026);
    expect(PURCHASE_TAX_2026.additional.reviewed).toBe(true);
  });

  it("adds VAT to the professional fees and totals cash to close", () => {
    const costs = closingCosts({
      price: 2_500_000,
      lawyerPct: 0.5,
      brokerPct: 2,
      inspection: 1_500,
      appraiser: 1_200,
      advisor: 2_500,
      renovation: 50_000,
      other: 1_000,
    });
    expect(costs.lawyer).toBeCloseTo(14_750, 2);
    expect(costs.broker).toBeCloseTo(59_000, 2);
    expect(costs.overheadRate).toBeCloseTo(6.02, 2);
    const cash = cashToClose({
      price: 2_500_000,
      downPayment: 750_000,
      lawyerPct: 0.5,
      brokerPct: 0,
    });
    expect(cash.loanNeeded).toBe(1_750_000);
    expect(cash.cashRequired).toBeGreaterThan(750_000);
    expect(cash.overheadRate).toBeCloseTo(1.62, 2);
  });
});

describe("mortgage and affordability", () => {
  it("computes LTV, PTI, payment shock and the stress payment", () => {
    const metrics = mortgageMetrics({
      price: 2_000_000,
      downPayment: 500_000,
      annualRatePct: 4.5,
      termYears: 30,
      monthlyIncome: 20_000,
    });
    expect(metrics.loan).toBe(1_500_000);
    expect(metrics.ltv).toBe(75);
    expect(metrics.monthly).toBeGreaterThan(7_000);
    expect(metrics.pti).toBeGreaterThan(30);
    expect(metrics.stressMonthly).toBeGreaterThan(metrics.monthly);
    expect(metrics.paymentShockPct).toBeGreaterThan(20);
  });

  it("derives a loan from a payment and a conservative affordability price", () => {
    expect(loanFromPayment(3_000, 4.5, 30)).toBeGreaterThan(580_000);
    const line = affordability({
      monthlyIncome: 25_000,
      equity: 600_000,
      annualRatePct: 4.5,
      termYears: 30,
    });
    expect(line.maxPayment).toBe(7_500);
    expect(line.maxLoan).toBeGreaterThan(0);
    expect(line.maxPrice).toBeGreaterThan(600_000);
    expect(["pti", "ltv"]).toContain(line.bindingLimit);
  });

  it("adds arnona, vaad, insurance and maintenance to the monthly ownership cost", () => {
    const costs = ownershipCosts({
      arnonaYearly: 6_000,
      vaadMonthly: 400,
      insuranceYearly: 2_400,
      maintenanceYearly: 3_600,
    });
    expect(costs.totalMonthly).toBe(1_400);
    expect(costs.totalYearly).toBe(16_800);
    const odd = ownershipCosts({
      arnonaYearly: 6_000,
      vaadMonthly: 400,
      insuranceYearly: 2_400,
      maintenanceYearly: 1_000,
    });
    expect(odd.totalMonthly).toBe(1_183.33);
    expect(odd.totalYearly).toBe(14_200);
  });
});

describe("property yield and sale", () => {
  it("computes gross and net yield with vacancy and expenses", () => {
    const yieldRow = rentalYield({
      monthlyRent: 6_000,
      propertyValue: 2_000_000,
      vacancyMonths: 1,
      annualExpenses: 12_000,
    });
    expect(yieldRow.grossYield).toBe(3.6);
    expect(yieldRow.annualRent).toBe(66_000);
    expect(yieldRow.netIncome).toBe(54_000);
    expect(yieldRow.netYield).toBe(2.7);
  });

  it("shows the net sale proceeds before the local betterment levy", () => {
    const sale = saleProceeds({
      salePrice: 3_000_000,
      purchasePrice: 2_000_000,
      mortgageBalance: 1_000_000,
      sellingCostsPct: 2,
      capitalGainsTaxPct: 25,
    });
    expect(sale.sellingCosts).toBe(60_000);
    expect(sale.capitalGainsTax).toBe(235_000);
    expect(sale.netProceeds).toBe(1_705_000);
    expect(sale.bettermentLevyNote).toContain("local committee");
  });
});

describe("resilience and mortgage extras", () => {
  it("compares a mortgage prepayment with an investment", () => {
    const result = prepayVsInvest({
      balance: 500_000,
      annualRatePct: 4.5,
      termMonths: 240,
      prepay: 100_000,
      annualReturnPct: 7,
      years: 10,
    });
    expect(result.interestSaved).toBeGreaterThan(0);
    expect(result.investmentGain).toBeGreaterThan(0);
    expect(result.note).toContain("guaranteed");
    const loss = prepayVsInvest({
      balance: 500_000,
      annualRatePct: 4.5,
      termMonths: 240,
      prepay: 100_000,
      annualReturnPct: -10,
      years: 1,
    });
    expect(loss.investmentGain).toBe(-10_000);
    expect(Number.isFinite(loss.difference)).toBe(true);
    const missing = prepayVsInvest({
      balance: 500_000,
      annualRatePct: 4.5,
      termMonths: 240,
      prepay: 100_000,
      annualReturnPct: Number.NaN,
      years: 1,
    });
    expect(missing.investmentGain).toBe(0);
  });

  it("weights a fixed and variable mortgage mix", () => {
    const mix = mortgageMix({
      total: 1_000_000,
      fixedSharePct: 60,
      fixedRatePct: 4,
      fixedYears: 20,
      variableRatePct: 5,
      variableYears: 25,
    });
    expect(mix.fixedLoan).toBe(600_000);
    expect(mix.variableLoan).toBe(400_000);
    expect(mix.blendedMonthly).toBeCloseTo(mix.fixedMonthly + mix.variableMonthly, 2);
    expect(mix.blendedRatePct).toBe(4.4);
  });

  it("measures emergency coverage, an income shock and debt-to-income", () => {
    expect(emergencyCoverage(30_000, 10_000)).toEqual({
      months: 3,
      level: "ok",
      targetMonths: 6,
    });
    expect(emergencyCoverage(0, 0).level).toBe("thin");
    expect(
      incomeShock({
        monthlyIncome: 20_000,
        dropPct: 50,
        monthlyObligations: 12_000,
        cashReserve: 12_000,
      }),
    ).toMatchObject({ monthlyGap: 2_000, coveredMonths: 6, survives: true });
    expect(debtToIncome(3_000, 10_000)).toEqual({ pct: 30, level: "moderate" });
    expect(debtToIncome(1_000, 0)).toEqual({ pct: null, level: "unknown" });
  });

  it("bands a user-entered credit score", () => {
    expect(creditScoreBand(780).band).toBe("excellent");
    expect(creditScoreBand(700).band).toBe("good");
    expect(creditScoreBand(620).band).toBe("fair");
    expect(creditScoreBand(500).band).toBe("poor");
    expect(creditScoreBand(null).band).toBe("unknown");
  });
});
