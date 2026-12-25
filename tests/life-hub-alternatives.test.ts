import { describe, expect, it } from "vitest";
import {
  birthLeavePlan,
  careerChecklist,
  carePlan,
  childPlan,
  coachingMode,
  coupleChecklist,
  estateChecklist,
  serviceChecklist,
  serviceGrantStatus,
  stageChecks,
  stageScenario,
  teenMode,
  weddingPlan,
} from "@/lib/life-hub";
import {
  ALTERNATIVE_TYPES,
  alternativeShare,
  alternativeType,
  staleAlternatives,
  validateAlternative,
} from "@/lib/alternatives";
import { INSURANCE_COOLING_OFF, coverageGaps, coverageMap } from "@/lib/insurance";
import type { InsurancePolicy } from "@/lib/types";

describe("child plan and teen mode", () => {
  it("projects the state savings and shows what the allowance covers", () => {
    const plan = childPlan({
      memberId: "c1",
      name: "Noa",
      birthYear: 2024,
      monthlyAllowance: 200,
      monthlyBudget: 1_500,
      parentMatch: true,
    });
    expect(plan.age).toBe(2);
    expect(plan.stage).toBe("baby");
    expect(plan.monthlyTotal).toBe(116);
    expect(plan.stateAccountAt18).toBe(116 * 12 * 16);
    expect(plan.stateAccountAt21).toBe(116 * 12 * 19);
    expect(plan.allowanceCoversPct).toBe(13.33);
    expect(plan.teenMode).toBeNull();
    const broken = childPlan({
      memberId: "c2",
      name: "Bad",
      birthYear: Number.NaN,
      monthlyAllowance: 0,
      monthlyBudget: 100,
      parentMatch: false,
    });
    expect(broken).toMatchObject({ age: 0, stage: "baby" });
    expect(broken.stateAccountAt18).toBeGreaterThan(0);
    expect(Number.isFinite(broken.stateAccountAt21)).toBe(true);
  });

  it("turns on teen mode only for 13-17 and keeps family totals private", () => {
    expect(teenMode(12, 500)).toBeNull();
    expect(teenMode(Number.NaN, 500)).toBeNull();
    const mode = teenMode(15, 600)!;
    expect(mode).toMatchObject({
      age: 15,
      monthlyLimit: 600,
      canSeeFamilyTotals: false,
      needsApprovalAbove: 300,
    });
    expect(mode.checks).toHaveLength(3);
  });
});

describe("service, career and couple", () => {
  it("checks the release grant window and amount", () => {
    const grant = { releaseDate: "2026-03-01", serviceMonths: 32, monthlyGrant: 100 };
    expect(serviceGrantStatus(grant, "2026-12-08")).toMatchObject({
      monthsSince: 9,
      eligible: true,
      amount: 3_200,
    });
    expect(serviceGrantStatus(grant, "2027-06-01")).toMatchObject({ eligible: false });
    expect(serviceGrantStatus(grant, "2027-03-01")).toMatchObject({ eligible: true });
    expect(serviceGrantStatus(grant, "2027-03-02")).toMatchObject({ eligible: false });
    expect(serviceGrantStatus(grant, "2026-02-28")).toMatchObject({ eligible: false });
    expect(serviceGrantStatus({ ...grant, claimed: true }, "2026-12-08").eligible).toBe(false);
    expect(
      serviceGrantStatus(
        { ...grant, serviceMonths: Number.NaN, monthlyGrant: Number.NaN },
        "2026-12-08",
      ).amount,
    ).toBe(0);
  });

  it("uses the calendar day, not the whole month, for the 12-month deadline", () => {
    const grant = { releaseDate: "2026-01-15", serviceMonths: 12, monthlyGrant: 100 };
    expect(serviceGrantStatus(grant, "2027-01-15").eligible).toBe(true);
    expect(serviceGrantStatus(grant, "2027-01-20").eligible).toBe(false);
  });

  it("prices a wedding and a birth leave, with checklists", () => {
    const wedding = weddingPlan({
      budget: 80_000,
      guests: 300,
      costPerGuest: 350,
      avgGift: 250,
      plannedMonths: 10,
    });
    expect(wedding.totalCost).toBe(105_000);
    expect(wedding.netCost).toBe(30_000);
    expect(wedding.giftCoverPct).toBe(71.43);
    expect(wedding.monthlySaving).toBe(0);
    const leave = birthLeavePlan({ months: 3, replacementPct: 75, monthlySalary: 12_000 });
    expect(leave).toMatchObject({ monthlyIncome: 9_000, monthlyGap: 3_000, totalGap: 9_000 });
    expect(serviceChecklist().items.length).toBeGreaterThan(0);
    expect(careerChecklist().link).toMatch(/^https:\/\//);
    expect(coupleChecklist().items).toContain(
      "Review beneficiaries on pension and life insurance.",
    );
  });
});

describe("estate, care and coaching", () => {
  it("lists the missing estate documents and the care gap", () => {
    const checks = estateChecklist({ hasWill: true });
    expect(checks).toHaveLength(5);
    expect(checks.find((check) => check.id === "will")?.done).toBe(true);
    expect(checks.find((check) => check.id === "poa")?.done).toBe(false);
    const care = carePlan({ monthlyCost: 12_000, years: 3, coverageMonthly: 4_000 });
    expect(care).toMatchObject({ monthlyGap: 8_000, totalGap: 288_000, fundedPct: 33.33 });
    expect(care.sources[0]).toMatch(/btl/);
  });

  it("chooses gentle, focus or normal and at most three checks", () => {
    expect(coachingMode({ gentle: true, hasRecentHardEvent: false, focusStage: false })).toBe(
      "gentle",
    );
    expect(coachingMode({ gentle: false, hasRecentHardEvent: true, focusStage: false })).toBe(
      "gentle",
    );
    expect(coachingMode({ gentle: false, hasRecentHardEvent: false, focusStage: true })).toBe(
      "focus",
    );
    expect(coachingMode({ gentle: false, hasRecentHardEvent: false, focusStage: false })).toBe(
      "normal",
    );
    expect(stageChecks({ checks: ["a", "b", "c", "d"] })).toEqual(["a", "b", "c"]);
    expect(stageChecks(null)).toEqual([]);
    expect(stageScenario("home")).toMatchObject({ prompt: "What if the rate rises by 2%?" });
    expect(stageScenario("unknown")).toBeNull();
  });
});

describe("alternative assets", () => {
  it("has a valuation and liquidity for every kind", () => {
    expect(ALTERNATIVE_TYPES.length).toBeGreaterThanOrEqual(9);
    for (const type of ALTERNATIVE_TYPES) {
      expect(type.fields.length).toBeGreaterThan(0);
      expect(type.label).toBeTruthy();
      expect(alternativeType(type.kind)).toBe(type);
    }
    expect(alternativeType("nope")).toBeNull();
  });

  it("measures the alternative and illiquid share", () => {
    expect(
      alternativeShare([
        { kind: "real_estate", valueIls: 2_000_000 },
        { kind: "reit", valueIls: 100_000 },
        { kind: "stock", valueIls: 900_000 },
      ]),
    ).toEqual({
      total: 3_000_000,
      alternatives: 2_100_000,
      alternativePct: 70,
      illiquidPct: 66.67,
    });
  });

  it("validates fields and finds stale manual values", () => {
    expect(validateAlternative("real_estate", {})).toMatchObject({ ok: false });
    expect(
      validateAlternative("real_estate", {
        address: "Herzl 1",
        purchasePrice: 1,
        purchaseDate: "2020-01-01",
        rentMonthly: 1,
        mortgageBalance: 0,
      }),
    ).toEqual({ ok: true, missing: [] });
    expect(
      validateAlternative("real_estate", {
        address: "Herzl 1",
        purchasePrice: 1,
        purchaseDate: "2020-02-30",
        rentMonthly: 1,
        mortgageBalance: 0,
      }),
    ).toMatchObject({ ok: false, missing: ["purchaseDate"] });
    expect(
      validateAlternative("private_equity", {
        fund: "Fund",
        commitment: 1,
        paidIn: 1,
        nav: 1,
        asOf: "not-a-date",
        lockup: "3y",
      }),
    ).toMatchObject({ ok: false, missing: ["asOf"] });
    expect(
      staleAlternatives(
        [
          { name: "Flat", kind: "real_estate", asOf: "2026-01-01" },
          { name: "REIT", kind: "reit", asOf: "2026-12-01" },
          { name: "Fund", kind: "private_equity", asOf: null },
          { name: "Broken", kind: "private_equity", asOf: "not-a-date" },
        ],
        "2026-12-08",
      ).map((row) => row.name),
    ).toEqual(["Fund", "Broken", "Flat"]);
  });
});

describe("insurance cover map", () => {
  const policy = (over: Partial<InsurancePolicy>): InsurancePolicy => ({
    id: 1,
    name: "Policy",
    kind: "health",
    provider: null,
    monthlyPremium: 100,
    ...over,
  });

  it("groups cover by person and kind", () => {
    const rows = coverageMap([
      policy({ id: 1, name: "Health A", kind: "health", insured: "Dana", monthlyPremium: 100 }),
      policy({ id: 2, name: "Health B", kind: "health", insured: "Dana", monthlyPremium: 50 }),
      policy({ id: 3, name: "Car", kind: "car", insured: "", monthlyPremium: 200 }),
    ]);
    expect(rows.find((row) => row.kind === "health")).toMatchObject({
      who: "Dana",
      monthly: 150,
      count: 2,
    });
    expect(rows.find((row) => row.kind === "car")?.who).toBe("");
  });

  it("names the usual gaps and the cooling-off rule", () => {
    const gaps = coverageGaps([policy({ kind: "health" })], true);
    expect(gaps.map((gap) => gap.kind)).toEqual(["life", "disability", "long_term_care"]);
    expect(
      coverageGaps(
        [
          policy({ kind: "life" }),
          policy({ kind: "disability" }),
          policy({ kind: "long_term_care" }),
        ],
        true,
      ),
    ).toEqual([]);
    expect(INSURANCE_COOLING_OFF.days).toBe(15);
    expect(INSURANCE_COOLING_OFF.link).toMatch(/^https:\/\//);
  });
});
