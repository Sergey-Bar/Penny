import { describe, expect, it } from "vitest";
import type { BenefitMatch } from "@/lib/benefits";
import { benefitsReminder } from "@/lib/benefits-reminder";

const match = (patch: Partial<BenefitMatch> = {}): BenefitMatch => ({
  id: "m",
  benefitId: "bank-a",
  opportunityType: "fees",
  title: "",
  reason: "",
  evidence: [],
  estimatedAnnualSaving: 500,
  savingBasis: "",
  confidence: "high",
  eligibility: "likely",
  kind: "partnerOffer",
  dismissKey: "x",
  actionHref: "/benefits",
  stale: false,
  ...patch,
});
const today = "2026-12-23";

describe("benefitsReminder", () => {
  it("stays quiet when nothing fits", () => {
    expect(benefitsReminder([], 0, [], today)).toBeNull();
    expect(benefitsReminder([match({ eligibility: "unlikely" })], 0, [], today)).toBeNull();
  });

  it("comes once every half year when something fits, rights included", () => {
    expect(benefitsReminder([], 2, [], today)).toMatchObject({ kind: "halfYear", count: 2 });
    const seen = ["benefits-reminder:2026-07-01"];
    expect(benefitsReminder([], 2, seen, "2026-12-29")).toBeNull();
    expect(benefitsReminder([], 2, seen, "2026-12-30")?.kind).toBe("halfYear");
  });

  it("comes in between only for a new, sizeable chance", () => {
    const seen = ["benefits-reminder:2026-11-01"];
    expect(benefitsReminder([match()], 3, seen, today)).toMatchObject({
      kind: "chance",
      saving: 500,
      count: 1,
    });
    expect(benefitsReminder([match({ estimatedAnnualSaving: 299 })], 3, seen, today)).toBeNull();
    expect(benefitsReminder([match({ confidence: "low" })], 3, seen, today)).toBeNull();
  });

  it("does not repeat once its keys are dismissed, and leaves two quiet weeks", () => {
    const first = benefitsReminder([match()], 0, [], today)!;
    expect(benefitsReminder([match()], 0, first.keys, "2027-02-01")).toBeNull();
    const other = match({ benefitId: "bank-b" });
    expect(benefitsReminder([other], 0, first.keys, "2027-01-05")).toBeNull();
    expect(benefitsReminder([other], 0, first.keys, "2027-01-06")?.kind).toBe("chance");
  });

  it("promises the best single saving, not a sum of overlapping offers", () => {
    const two = [match(), match({ benefitId: "bank-b", estimatedAnnualSaving: 700 })];
    expect(benefitsReminder(two, 0, [], today)?.saving).toBe(700);
  });
});
