import { describe, expect, it } from "vitest";
import {
  assessProtection,
  INSURANCE_TAXONOMY,
  validateInsuranceManifest,
} from "../../packages/core/src/finance360";

const member = {
  id: "m1",
  facts: {
    "dependants.kind": "children",
    "children.count": 2,
    "income.kind": "salaried",
    "income.monthly": 15_000,
    "housing.kind": "owner",
    "car.owned": true,
    age: 38,
  },
};

describe("finance360 insurance taxonomy and state-first protection", () => {
  it("validates every required insurance type has a rule or an explicit reason", () => {
    expect(validateInsuranceManifest()).toEqual([]);
    expect(INSURANCE_TAXONOMY.length).toBeGreaterThan(30);
    const types = new Set(INSURANCE_TAXONOMY.map((item) => item.type));
    for (const type of [
      "term_life",
      "mortgage_life",
      "private_medical",
      "disability_income",
      "long_term_care",
      "home_structure",
      "compulsory_car",
      "travel",
    ]) {
      expect(types.has(type), type).toBe(true);
    }
  });

  it("counts employer disability cover before calling a standalone policy a gap or overlap", () => {
    const report = assessProtection({
      members: [member],
      policies: [],
      stateCovers: { m1: { medicalBasket: true, employerDisabilityPct: 80 } },
      liquidSavings: 60_000,
    });
    const disability = report.members.m1.find((item) => item.type === "disability_income");
    expect(disability?.status).toBe("no_gap");
    expect(disability?.stateCoverApplied.length).toBeGreaterThan(0);

    const withPolicy = assessProtection({
      members: [member],
      policies: [{ id: "p1", type: "disability_income", insuredMemberId: "m1" }],
      stateCovers: { m1: { employerDisabilityPct: 80 } },
    });
    expect(withPolicy.members.m1.find((item) => item.type === "disability_income")?.status).toBe(
      "overlap",
    );
    expect(withPolicy.overlaps.some((item) => item.kind === "disability_pension")).toBe(true);
  });

  it("never flags a gap before state cover is counted", () => {
    const report = assessProtection({
      members: [
        { id: "m2", facts: { "income.kind": "salaried", "housing.kind": "renter", age: 70 } },
      ],
      policies: [],
      stateCovers: { m2: { medicalBasket: true, hmoSupplemental: true, longTermCareState: true } },
    });
    const ltc = report.members.m2.find((item) => item.type === "long_term_care");
    expect(ltc?.status).toBe("no_gap");
    expect(ltc?.stateCoverApplied.length).toBeGreaterThan(0);
    const surgery = report.members.m2.find((item) => item.type === "private_surgery");
    expect(["no_gap", "self_insure_candidate"]).toContain(surgery?.status);
  });

  it("detects overlapping policies on the same member", () => {
    const report = assessProtection({
      members: [member],
      policies: [
        { id: "life", type: "term_life", insuredMemberId: "m1" },
        { id: "mortgage", type: "mortgage_life", insuredMemberId: "m1" },
        { id: "surgery", type: "private_surgery", insuredMemberId: "m1" },
        { id: "supp", type: "hmo_supplemental", insuredMemberId: "m1" },
        { id: "car", type: "comprehensive_car", insuredMemberId: "m1" },
        { id: "compulsory", type: "compulsory_car", insuredMemberId: "m1" },
        { id: "travel", type: "travel", insuredMemberId: "m1" },
        { id: "travelHealth", type: "travel_health", insuredMemberId: "m1" },
      ],
    });
    const kinds = report.overlaps.map((item) => item.kind);
    expect(kinds).toContain("life_mortgage");
    expect(kinds).toContain("health_surgery");
    expect(kinds).toContain("motor");
    expect(kinds).toContain("travel");
  });

  it("treats informational rows as information only and reports missing facts", () => {
    const report = assessProtection({ members: [{ id: "m3", facts: {} }], policies: [] });
    const statutory = report.members.m3.find((item) => item.type === "statutory_basket");
    expect(statutory?.status).toBe("no_gap");
    expect(statutory?.informational).toBe(true);
    expect(report.informational.some((row) => row.type === "statutory_basket")).toBe(true);
    expect(report.missingFacts.length).toBeGreaterThan(0);
  });

  it("reports affordability without giving advice", () => {
    const report = assessProtection({
      members: [member],
      policies: [{ id: "p", type: "term_life", insuredMemberId: "m1", premiumMonthly: 3_000 }],
      householdIncomeMonthly: 10_000,
    });
    expect(report.affordability?.incomeRatio).toBeCloseTo(0.3, 4);
    expect(report.affordability?.note.en).not.toMatch(/buy|recommend/i);
  });
});
