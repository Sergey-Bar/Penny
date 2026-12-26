import { describe, expect, it } from "vitest";
import {
  NATIONAL_INSURANCE_2026,
  fiMonthlyPension,
  fundIncomeSource,
  householdRetirementIncome,
  memberRetirementIncome,
  nationalInsuranceRange,
  nationalInsuranceSource,
  otherAnnuitySource,
  pensionLiquidity,
  type MemberRetirementInput,
} from "@/lib/retirement-income";
import { buildPensionHoldings } from "@/lib/pension-overview";
import { fiOdds } from "@/lib/fi";

const fund = (over: Record<string, unknown> = {}) => ({
  assetId: 1,
  name: "Pension · Migdal",
  type: "pension" as const,
  member: "Dana",
  provider: "Migdal",
  status: "active" as const,
  balance: 300_000,
  balanceAsOf: "2026-06-30",
  joinDate: "2015-01-01",
  lastDeposit: "2026-11-01",
  regularDeposit: 1_500,
  feeDeposit: 1.5,
  feeBalance: 0.15,
  liquidityDate: null,
  reportAsOf: "2026-06-30",
  reportId: "3",
  expectedAnnuity: 2_000,
  expectedAnnuityWithDeposits: 2_200,
  ...over,
});

const member = (over: Partial<MemberRetirementInput> = {}): MemberRetirementInput => ({
  id: "dana",
  name: "Dana",
  retirementAge: 67,
  sources: [fundIncomeSource(fund()), nationalInsuranceSource({ contributionYears: 30 })],
  ...over,
});

describe("retirement income from all sources", () => {
  it("sums each source and reconciles the household total", () => {
    const one = memberRetirementIncome(member());
    expect(one.total).toBe(2_200 + NATIONAL_INSURANCE_2026.baseMonthly * 1.5);
    expect(one.missing).toEqual([]);

    const household = householdRetirementIncome([
      member(),
      member({
        id: "dan",
        name: "Dan",
        sources: [
          fundIncomeSource(
            fund({ assetId: 2, expectedAnnuity: null, expectedAnnuityWithDeposits: null }),
          ),
        ],
      }),
    ]);
    expect(household.members).toHaveLength(2);
    expect(household.reconciliation).toBe(0);
    expect(household.total).toBe(one.total);
    expect(household.complete).toBe(false);
    expect(household.missing).toEqual(["dan:fund:2"]);
  });

  it("rejects coerced boolean anniversary amounts and contribution years", () => {
    expect(
      otherAnnuitySource({
        id: "a",
        label: "Annuity",
        monthlyAmount: true as unknown as number,
      }).monthlyAmount,
    ).toBeNull();
    expect(
      nationalInsuranceSource({ contributionYears: true as unknown as number }).monthlyAmount,
    ).toBe(NATIONAL_INSURANCE_2026.baseMonthly);
    expect(nationalInsuranceSource({ monthlyAmount: " " as unknown as number }).monthlyAmount).toBe(
      NATIONAL_INSURANCE_2026.baseMonthly,
    );
  });

  it("shows a missing annuity as missing, never zero", () => {
    const source = fundIncomeSource(
      fund({ expectedAnnuity: null, expectedAnnuityWithDeposits: null }),
    );
    expect(source.monthlyAmount).toBeNull();
    const row = memberRetirementIncome(member({ sources: [source] }));
    expect(row.total).toBe(0);
    expect(row.missing).toEqual(["fund:1"]);
  });

  it("treats non-finite fund annuities as missing and negative values as zero", () => {
    const broken = fundIncomeSource(
      fund({ expectedAnnuity: Number.NaN, expectedAnnuityWithDeposits: null }),
    );
    expect(broken.monthlyAmount).toBeNull();
    expect(memberRetirementIncome(member({ sources: [broken] })).missing).toEqual(["fund:1"]);
    const negative = fundIncomeSource(
      fund({ expectedAnnuity: -200, expectedAnnuityWithDeposits: null }),
    );
    expect(negative.monthlyAmount).toBe(0);
  });

  it("prefers a fund's expected annuity with deposits and falls back to the report date", () => {
    const source = fundIncomeSource(fund({ expectedAnnuityWithDeposits: null }));
    expect(source.monthlyAmount).toBe(2_000);
    expect(source.asOf).toBe("2026-06-30");
    expect(source.kind).toBe("pension");
  });

  it("uses the National Insurance base and seniority addition with a range", () => {
    const ni = nationalInsuranceSource({ contributionYears: 30 });
    expect(ni.monthlyAmount).toBe(2_757);
    expect(ni.official).toBe(true);
    expect(nationalInsuranceRange(ni)).toEqual({ low: 2_481.3, high: 3_032.7 });
    expect(nationalInsuranceSource({ contributionYears: 2 }).monthlyAmount).toBe(1_911.52);
    expect(nationalInsuranceSource({ monthlyAmount: 2_000 }).monthlyAmount).toBe(2_000);
  });

  it("keeps other annuities and the as-of date", () => {
    const other = otherAnnuitySource({
      id: "annuity-1",
      label: "Private annuity",
      monthlyAmount: 500,
      asOf: "2026-01-01",
      source: "Policy",
    });
    expect(other).toMatchObject({ kind: "annuity", monthlyAmount: 500, asOf: "2026-01-01" });
    const row = memberRetirementIncome(member({ sources: [other] }));
    expect(row.asOf).toBe("2026-01-01");
  });

  it("uses the computed figure in FI when available and the manual one otherwise", () => {
    const computed = householdRetirementIncome([member()]);
    expect(fiMonthlyPension(computed, 0)).toEqual({ amount: computed.total, source: "computed" });
    expect(fiMonthlyPension(householdRetirementIncome([]), 3_000)).toEqual({
      amount: 3_000,
      source: "manual",
    });
    expect(fiMonthlyPension(null, 0)).toEqual({ amount: 0, source: "missing" });
    const zeroKnown = householdRetirementIncome([
      member({
        sources: [
          otherAnnuitySource({
            id: "none",
            label: "Known zero annuity",
            monthlyAmount: 0,
          }),
        ],
      }),
    ]);
    expect(zeroKnown.complete).toBe(true);
    expect(fiMonthlyPension(zeroKnown, 3_000)).toEqual({ amount: 0, source: "computed" });
  });
});

describe("pension liquidity", () => {
  it("treats a pension as locked and a mature study fund as liquid", () => {
    expect(pensionLiquidity(fund(), "2026-12-08")).toMatchObject({
      state: "locked",
      reason: "retirement",
    });
    expect(
      pensionLiquidity(
        fund({ type: "study_fund", joinDate: "2019-01-01", liquidityDate: null }),
        "2026-12-08",
      ),
    ).toMatchObject({ state: "liquid", date: "2025-01-01" });
    expect(
      pensionLiquidity(
        fund({ type: "study_fund", joinDate: "2024-01-01", liquidityDate: null }),
        "2026-12-08",
      ),
    ).toMatchObject({ state: "conditionally_liquid", date: "2030-01-01" });
    expect(
      pensionLiquidity(
        fund({ type: "study_fund", joinDate: "2024-02-29", liquidityDate: null }),
        "2026-12-08",
      ),
    ).toMatchObject({ state: "conditionally_liquid", date: "2030-02-28" });
    expect(
      pensionLiquidity(
        fund({ type: "study_fund", joinDate: "2026-02-30", liquidityDate: null }),
        "2026-12-08",
      ),
    ).toMatchObject({ state: "locked", date: null, reason: "noJoinDate" });
    expect(
      pensionLiquidity(
        fund({
          type: "study_fund",
          joinDate: "2024-01-01",
          liquidityDate: null,
          status: "inactive",
        }),
        "2026-12-08",
      ),
    ).toMatchObject({
      state: "conditionally_liquid",
      date: "2030-01-01",
      reason: "inactiveStudyFund",
    });
    expect(pensionLiquidity(fund({ liquidityDate: "2026-01-01" }), "2026-12-08")).toMatchObject({
      state: "liquid",
      reason: "liquidityDateReached",
    });
  });

  it("derives expected annuity from the report details in the holding model", () => {
    const holdings = buildPensionHoldings([
      {
        id: 1,
        name: "Fund",
        type: "pension",
        manualValue: 1_000,
        valueIls: 1_000,
        feeDeposit: null,
        feeBalance: null,
        monthlyDeposit: null,
        details: JSON.stringify({
          expectedAnnuity: 1_500,
          expectedAnnuityWithDeposits: 1_600,
          reportAsOf: "2026-06-30",
        }),
      },
    ]);
    expect(holdings[0]).toMatchObject({
      expectedAnnuity: 1_500,
      expectedAnnuityWithDeposits: 1_600,
    });
    expect(fundIncomeSource(holdings[0]).monthlyAmount).toBe(1_600);
  });
});

describe("retirement planner range", () => {
  it("returns a deterministic probability and p10/p50/p90 around a target", () => {
    const odds = fiOdds(100_000, 3_000, 0.07, 1_000_000, 25);
    expect(odds.probability).toBeGreaterThanOrEqual(0);
    expect(odds.probability).toBeLessThanOrEqual(1);
    if (odds.p10 != null && odds.p50 != null && odds.p90 != null) {
      expect(odds.p10).toBeLessThanOrEqual(odds.p50);
      expect(odds.p50).toBeLessThanOrEqual(odds.p90);
    }
    expect(fiOdds(100_000, 3_000, 0.07, 1_000_000, 25)).toEqual(odds);
  });

  it("improves with a higher monthly saving", () => {
    const low = fiOdds(100_000, 1_000, 0.07, 2_000_000, 25);
    const high = fiOdds(100_000, 5_000, 0.07, 2_000_000, 25);
    expect(high.probability).toBeGreaterThanOrEqual(low.probability);
  });
});
