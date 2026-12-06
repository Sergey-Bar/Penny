import { describe, expect, it } from "vitest";
import { likelyRights, RIGHT_INFO, type RightsAnswers } from "@/lib/life-tools";

const base: RightsAnswers = {
  worked: true,
  income: 7_000,
  kids: 1,
  age55: false,
  reserveDays: 0,
  renting: false,
  lostJob: false,
  singleParent: false,
  disability: false,
  relationshipStatus: "married",
  childAges: [8],
  disabledChild: false,
};

describe("rights checklist table", () => {
  const cases: {
    name: string;
    answers: Partial<RightsAnswers>;
    expected?: string[];
    notExpected?: string[];
  }[] = [
    {
      name: "married renter with a child gets the baseline child rights",
      answers: { relationshipStatus: "married" },
      expected: ["workGrant", "childAllowance", "childSavings", "arnona"],
      notExpected: ["supportAdvance", "daycare"],
    },
    {
      name: "divorced parent with a child gets the support advance and study grant",
      answers: { relationshipStatus: "divorced", income: 7_000 },
      expected: ["supportAdvance", "studyGrant", "incomeSupport"],
    },
    {
      name: "single parent with a child under 5 gets daycare priority",
      answers: { relationshipStatus: "single", childAges: [4] },
      expected: ["daycare"],
    },
    {
      name: "single parent with an older child does not get daycare",
      answers: { relationshipStatus: "single", childAges: [6] },
      notExpected: ["daycare"],
    },
    {
      name: "a recognized disability adds the pension and tax exemption",
      answers: { relationshipStatus: "married", disability: true },
      expected: ["disabilityPension", "disabilityTaxExemption"],
    },
    {
      name: "a disabled child adds the disabled-child benefit",
      answers: { relationshipStatus: "married", disabledChild: true },
      expected: ["disabledChildBenefit"],
    },
  ];

  for (const row of cases) {
    it(row.name, () => {
      const rights = likelyRights({ ...base, ...row.answers });
      for (const right of row.expected ?? []) expect(rights).toContain(right);
      for (const right of row.notExpected ?? []) expect(rights).not.toContain(right);
    });
  }

  it("gives every right an official link, a year and a check date", () => {
    for (const [right, info] of Object.entries(RIGHT_INFO)) {
      expect(info.link, right).toMatch(/^https:\/\//);
      expect(info.year, right).toBe(2026);
      expect(info.checkedOn, right).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
