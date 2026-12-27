import { describe, expect, it } from "vitest";
import { IL } from "@/lib/il-defaults";
import {
  creditCheck,
  depositPlan,
  lossOffset,
  marginalRate,
  type CreditAnswers,
} from "@/lib/tax-benefits";

const base: CreditAnswers = {
  sex: "woman",
  children: [0, 0, 0, 0, 0, 0],
  singleParent: false,
  degree: "none",
  service: "none",
  aliyahYear: 0,
  monthlyGross: 15_000,
  donations: 0,
  lifeInsurance: 0,
  privatePension: 0,
  changedJobs: false,
  qualifyingTown: false,
};

describe("marginalRate", () => {
  it("picks the bracket the next shekel falls in", () => {
    expect(marginalRate(5_000)).toBe(0.1);
    expect(marginalRate(15_000)).toBe(0.2);
    expect(marginalRate(1_000_000)).toBe(0.5);
  });
});

describe("creditCheck", () => {
  it("nothing extra: entitled equals likely, no refund", () => {
    const r = creditCheck(base);
    expect(r.likely).toBe(2.75);
    expect(r.entitled).toBe(2.75);
    expect(r.refund).toBe(0);
    expect(r.checks).toEqual([]);
  });

  it("keeps the 2026 mother's 13-17 point explicit", () => {
    expect(IL.year).toBe(2026);
    expect(IL.creditPointRules.childWoman[4]).toBe(2);
    expect(IL.creditPointRules.childMan[4]).toBe(1);
  });

  it("children by age: mother vs father", () => {
    const kids = [1, 1, 0, 0, 2, 0];
    expect(creditCheck({ ...base, children: kids }).likely).toBe(2.75 + 2.5 + 4.5 + 4);
    const dad = creditCheck({ ...base, sex: "man", children: kids });
    expect(dad.likely).toBe(2.25 + 2.5 + 4.5 + 2);
    expect(dad.checks).toContain("fatherKids");
  });

  it("degree + full service + donation add up, worth 242 × 12 per point", () => {
    const r = creditCheck({ ...base, degree: "ba", service: "full", donations: 1_000 });
    expect(r.extra).toBe(3);
    expect(r.refund).toBeCloseTo(3 * 2_904 + 350, 5);
    expect(r.checks).toEqual(["form101", "donations"]);
  });

  it("donation below the minimum gives nothing, and the minimum itself qualifies", () => {
    expect(creditCheck({ ...base, donations: 206 }).refund).toBe(0);
    expect(creditCheck({ ...base, donations: 207 }).refund).toBeCloseTo(207 * 0.35, 2);
  });

  it("refund never exceeds the tax actually paid", () => {
    const r = creditCheck({
      ...base,
      monthlyGross: 6_000,
      degree: "ba",
      service: "full",
      aliyahYear: 2,
    });
    expect(r.refund).toBe(0); // 2.75 points already wipe out tax on ₪6,000
  });
});

describe("family-structure credit points", () => {
  const kids = [0, 0, 0, 0, 1, 0];

  it("divorced/separated parent gets one point, never cumulative with the single-parent point", () => {
    const r = creditCheck({
      ...base,
      structure: "divorced",
      singleParent: true,
      children: kids,
    });
    expect(r.extra).toBe(1);
    expect(r.lines.map((line) => line.id)).toEqual(["divorcedParent"]);
  });

  it("one parent gets both child-point columns plus one point", () => {
    const r = creditCheck({ ...base, structure: "single", children: kids });
    expect(r.likely).toBe(2.75 + 2 + 1);
    expect(r.extra).toBe(1);
    expect(r.lines.map((line) => line.id)).toEqual(["soleParent"]);
  });

  it("remarried payer of support to a former spouse gets one point", () => {
    const r = creditCheck({
      ...base,
      structure: "divorced",
      remarried: true,
      paysExSpouseSupport: true,
    });
    expect(r.extra).toBe(2);
    expect(r.lines.map((line) => line.id)).toEqual(["divorcedParent", "exSpouseSupport"]);
  });

  it("a disabled child adds two points per child", () => {
    const r = creditCheck({ ...base, children: kids, disabledChild: 2 });
    expect(r.extra).toBe(4);
    expect(r.lines.find((line) => line.id === "disabledChild")?.points).toBe(4);
  });

  it("father in shared custody gets the extra point only when paying support", () => {
    const withSupport = creditCheck({
      ...base,
      sex: "man",
      structure: "divorced",
      sharedCustody: true,
      paysChildSupport: true,
      children: kids,
    });
    expect(withSupport.extra).toBe(2);
    const without = creditCheck({
      ...base,
      sex: "man",
      structure: "divorced",
      sharedCustody: true,
      paysChildSupport: false,
      children: kids,
    });
    expect(without.extra).toBe(1);
  });

  it("relative in an institution replaces disabled-child points with the section 44 credit", () => {
    const r = creditCheck({
      ...base,
      children: kids,
      disabledChild: 3,
      institutionalizedRelative: true,
      institutionAnnualCost: 42_500,
      monthlyGross: 15_000,
    });
    expect(r.extra).toBe(0);
    expect(r.lines.map((line) => line.id)).toEqual(["institutionRelative"]);
    // 35% × (42,500 − 12.5% × 180,000) = 7,000
    expect(r.lines[0].amount).toBeCloseTo(7_000, 5);
  });

  it("every new line carries a year and an official source", () => {
    const r = creditCheck({
      ...base,
      structure: "divorced",
      sharedCustody: true,
      paysChildSupport: true,
      remarried: true,
      paysExSpouseSupport: true,
      children: kids,
      disabledChild: 1,
    });
    expect(r.lines.length).toBeGreaterThan(0);
    for (const line of r.lines) {
      expect(line.year).toBe(2026);
      expect(line.source).toMatch(/^https:\/\//);
    }
  });
});

describe("depositPlan", () => {
  it("salaried: pension credit up to 7% of the capped salary, study fund up to the ceiling", () => {
    const r = depositPlan({
      selfEmployed: false,
      monthlyIncome: 20_000,
      pensionMonthly: 600,
      studyMonthly: 1_000,
    });
    expect(r.pension.max).toBeCloseTo(0.07 * 9_700 * 12, 5);
    expect(r.pension.unused).toBeCloseTo(0.07 * 9_700 * 12 - 7_200, 5);
    expect(r.pension.benefitMax).toBeCloseTo(0.35 * 0.07 * 9_700 * 12, 5);
    expect(r.study.max).toBeCloseTo(15_712 * 1.2, 5);
    expect(r.study.benefit).toBeCloseTo(0.31 * 0.75 * 12_000, 5);
  });

  it("self-employed: 16.5% pension split into credit and deduction, 4.5% study fund", () => {
    const r = depositPlan({
      selfEmployed: true,
      monthlyIncome: 15_000,
      pensionMonthly: 0,
      studyMonthly: 0,
    });
    const q = 180_000;
    expect(r.pension.max).toBeCloseTo(0.165 * q, 5);
    expect(r.pension.benefitMax).toBeCloseTo(0.35 * 0.055 * q + 0.2 * 0.11 * q, 5);
    expect(r.study.max).toBeCloseTo(0.045 * q, 5);
    expect(r.missed).toBeCloseTo(r.pension.benefitMax + r.study.benefitMax, 5);
  });

  it("caps qualifying income", () => {
    expect(
      depositPlan({
        selfEmployed: true,
        monthlyIncome: 100_000,
        pensionMonthly: 0,
        studyMonthly: 0,
      }).pension.max,
    ).toBeCloseTo(38_412, 0);
  });

  it("prices a benefit across tax brackets, not at one marginal rate", () => {
    const r = depositPlan({
      selfEmployed: false,
      monthlyIncome: 18_500,
      pensionMonthly: 0,
      studyMonthly: 1_000,
    });
    // Part of the exempt employer contribution moves into the 31% bracket.
    expect(r.study.benefit).toBeGreaterThan(0.2 * 0.75 * 12_000);
    expect(r.study.benefit).toBeLessThan(0.31 * 0.75 * 12_000);
  });

  it("treats negative deposits and income as zero instead of negative benefits", () => {
    const r = depositPlan({
      selfEmployed: false,
      monthlyIncome: -5_000,
      pensionMonthly: -500,
      studyMonthly: -100,
    });
    expect(r.pension.max).toBe(0);
    expect(r.pension.now).toBe(0);
    expect(r.pension.benefit).toBe(0);
    expect(r.study.now).toBe(0);
    expect(r.study.benefit).toBe(0);
    expect(Number.isFinite(r.missed)).toBe(true);
  });
});

describe("lossOffset", () => {
  it("saves 25% of the smaller of gains and losses, carries the rest", () => {
    expect(lossOffset(40_000, 10_000)).toEqual({
      taxBefore: 10_000,
      taxAfter: 7_500,
      saved: 2_500,
      carryForward: 0,
    });
    expect(lossOffset(5_000, 8_000)).toEqual({
      taxBefore: 1_250,
      taxAfter: 0,
      saved: 1_250,
      carryForward: 3_000,
    });
    expect(lossOffset(-5_000, -1_000)).toEqual({
      taxBefore: 0,
      taxAfter: 0,
      saved: 0,
      carryForward: 0,
    });
    expect(lossOffset(Number.NaN, 4_000)).toEqual({
      taxBefore: 0,
      taxAfter: 0,
      saved: 0,
      carryForward: 4_000,
    });
  });
});
