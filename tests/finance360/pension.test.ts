import { describe, expect, it } from "vitest";
import {
  compareFunds,
  feeImpact,
  hasLicensedFeed,
  MYGEMEL_URL,
  normalizeFund,
  PENSION_MANIFEST,
  validatePensionManifest,
} from "../../packages/core/src/finance360";

const funds = [
  {
    id: "f1",
    manager: "A",
    wrapper: "comprehensive_pension",
    track: "general",
    trackFamily: "general",
    returns: { "12": 0.06, "36": null },
    feeStructure: { managementPct: 0.5, depositPct: 0 },
    sharpe: 0.8,
    aum: 100,
    risk: "medium",
    compensation: 500,
  },
  {
    id: "f2",
    manager: "B",
    wrapper: "comprehensive_pension",
    track: "equity",
    trackFamily: "equity",
    returns: { "12": 0.12 },
    feeStructure: { managementPct: 0.2 },
    sharpe: 0.5,
    aum: 10,
    risk: "high",
    compensation: 0,
  },
  {
    id: "f3",
    manager: "C",
    wrapper: "study_fund",
    track: "kosher",
    trackFamily: "kosher",
    returns: { "12": null },
    feeStructure: { managementPct: null },
    sharpe: null,
    aum: null,
    risk: "medium",
    kosher: true,
    liquidity: "liquid",
  },
];

describe("finance360 pension comparison and fee impact", () => {
  it("validates the wrappers and track families manifest", () => {
    expect(validatePensionManifest()).toEqual([]);
    expect(PENSION_MANIFEST.length).toBeGreaterThan(18);
  });

  it("keeps missing values as not available, never zero", () => {
    const row = normalizeFund(funds[0], true);
    expect(row.returns["36"]).toBeNull();
    expect(row.totalFeePct).toBe(0.5);
    const empty = normalizeFund(funds[2], false);
    expect(empty.feeManagementPct).toBeNull();
    expect(empty.totalFeePct).toBeNull();
    expect(empty.sharpe).toBeNull();
    expect(empty.linkOnly).toBe(true);
    expect(empty.mygemelUrl).toBe(MYGEMEL_URL);
  });

  it("orders only by the chosen objective and never by hidden compensation", () => {
    const byFees = compareFunds(funds, { wrapper: "comprehensive_pension", objective: "fees" });
    expect(byFees.rows.map((row) => row.id)).toEqual(["f2", "f1"]);
    const byReturn = compareFunds(funds, { objective: "return_12m" });
    expect(byReturn.rows.map((row) => row.id)).toEqual(["f2", "f1", "f3"]);
    const withoutCompensation = funds.map(({ compensation: _compensation, ...rest }) => rest);
    expect(
      compareFunds(withoutCompensation, { objective: "fees" }).rows.map((row) => row.id),
    ).toEqual(["f2", "f1", "f3"]);
    const inputOrder = compareFunds(funds, {});
    expect(inputOrder.rows.map((row) => row.id)).toEqual(["f1", "f2", "f3"]);
  });

  it("filters by the stated wrapper, kosher and risk constraints", () => {
    const result = compareFunds(funds, {
      wrapper: "comprehensive_pension",
      kosher: true,
      riskCapacity: "low",
      objective: "fees",
    });
    expect(result.rows.map((row) => row.id)).toEqual(["f1"]);
    expect(result.excluded.some((row) => row.id === "f3" && row.reasonKey === "wrapper")).toBe(
      true,
    );
    expect(compareFunds(funds, { riskCapacity: "low" }).rows.map((row) => row.id)).toEqual([
      "f1",
      "f3",
    ]);
  });

  it("shows a fee-impact range with assumptions and a positive gap for a cheaper fee", () => {
    const result = feeImpact({
      currentBalance: 100_000,
      monthlyDeposit: 1_000,
      years: 10,
      currentFeePct: 0.9,
      candidateFeePct: 0.3,
    });
    expect(result.feeDifferencePct).toBeCloseTo(0.6, 4);
    expect(result.projectedGap).toBeGreaterThan(0);
    expect(result.projectedBalanceCandidate).toBeGreaterThan(result.projectedBalanceCurrent);
    expect(result.totalFeeDifference).toBeGreaterThan(0);
    expect(result.assumptions.length).toBeGreaterThanOrEqual(3);
    expect(
      result.assumptions.some((line) => /not a forecast|אינו תחזית/i.test(`${line.he} ${line.en}`)),
    ).toBe(true);
  });

  it("is link-only without a licence reference", () => {
    expect(hasLicensedFeed(null)).toBe(false);
    expect(hasLicensedFeed("")).toBe(false);
    expect(hasLicensedFeed("agreement-2026")).toBe(true);
  });
});
