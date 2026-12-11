import { describe, expect, it } from "vitest";
import { BEREAVEMENT_RIGHTS, CONSUMER_RIGHTS } from "@/lib/consumer-rights";

describe("consumer rights", () => {
  it("covers duplicate cover, unused benefits, claims, chargebacks, warranties and digital refunds", () => {
    expect(CONSUMER_RIGHTS.map((row) => row.key)).toEqual([
      "duplicateCover",
      "unusedBenefits",
      "smallClaims",
      "chargeback",
      "warranty",
      "subscription",
      "appStore",
      "unauthorizedCharge",
      "scamRecovery",
    ]);
    expect(CONSUMER_RIGHTS.every((row) => row.links.length > 0)).toBe(true);
  });
});

describe("bereavement rights", () => {
  it("covers survivor benefits, inheritance, funeral costs and the estate review", () => {
    expect(BEREAVEMENT_RIGHTS.map((row) => row.key)).toEqual([
      "survivorBenefits",
      "inheritance",
      "funeralCosts",
      "estateReview",
    ]);
  });
});
