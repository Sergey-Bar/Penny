import { describe, expect, it } from "vitest";
import {
  ALIYAH_RIGHTS,
  BEREAVEMENT_RIGHTS,
  CONSUMER_RIGHTS,
  EDUCATION_RIGHTS,
  EMPLOYMENT_RIGHTS,
  FAMILY_RIGHTS,
  HEALTH_RIGHTS,
  PROPERTY_RIGHTS,
  WORK_RIGHTS,
} from "@/lib/consumer-rights";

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

describe("aliyah rights", () => {
  it("covers the absorption basket, rent, ulpan, tax, customs and mortgage", () => {
    expect(ALIYAH_RIGHTS.map((row) => row.key)).toEqual([
      "absorptionBasket",
      "rentHelp",
      "ulpan",
      "aliyahTax",
      "customs",
      "aliyahMortgage",
    ]);
  });
});

describe("family rights", () => {
  it("covers daycare, after-school, credit points, arnona, rent and mortgage", () => {
    expect(FAMILY_RIGHTS.map((row) => row.key)).toEqual([
      "daycare",
      "afterSchool",
      "creditPoints",
      "arnona",
      "rent",
      "familyMortgage",
    ]);
  });
});

describe("education rights", () => {
  it("covers scholarships, tuition, student loans, study fund and training", () => {
    expect(EDUCATION_RIGHTS.map((row) => row.key)).toEqual([
      "scholarships",
      "tuition",
      "studentLoan",
      "studyFund",
      "training",
    ]);
  });
});

describe("employment rights", () => {
  it("covers unemployment, work grant, retraining, maternity, sick pay and severance", () => {
    expect(EMPLOYMENT_RIGHTS.map((row) => row.key)).toEqual([
      "unemployment",
      "workGrant",
      "retraining",
      "maternity",
      "sickPay",
      "severance",
    ]);
  });
});

describe("health rights", () => {
  it("covers disability, long-term care, health basket, fertility, dental and caregiver", () => {
    expect(HEALTH_RIGHTS.map((row) => row.key)).toEqual([
      "disability",
      "longTermCare",
      "healthBasket",
      "fertility",
      "dental",
      "caregiver",
    ]);
  });
});

describe("property rights", () => {
  it("covers purchase tax, betterment, arnona, disability vehicle, interest caps and savings safety", () => {
    expect(PROPERTY_RIGHTS.map((row) => row.key)).toEqual([
      "purchaseTax",
      "betterment",
      "propertyArnona",
      "disabilityVehicle",
      "interestCaps",
      "savingsSafety",
    ]);
  });
});

describe("work and pension rights", () => {
  it("covers vacation, convalescence, severance, study fund and pension", () => {
    expect(WORK_RIGHTS.map((row) => row.key)).toEqual([
      "vacation",
      "convalescence",
      "workSeverance",
      "workStudyFund",
      "workPension",
    ]);
  });
});
