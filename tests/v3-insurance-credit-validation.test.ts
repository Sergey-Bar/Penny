import { describe, expect, it } from "vitest";
import { addCreditScore, upsertInsurancePolicy, type SqlClient } from "@penny/db";

const client = {} as unknown as SqlClient;
const basePolicy = {
  name: "Health",
  kind: "health",
  monthlyPremium: 120,
  startDate: "2026-01-01",
  endDate: "2026-12-31",
};

describe("v3 insurance and credit score strict validation", () => {
  it("rejects impossible and malformed policy dates", async () => {
    for (const startDate of ["2026-02-30", "2026-04-31", "2026-13-01", true, 123]) {
      expect(await upsertInsurancePolicy(client, "1", { ...basePolicy, startDate })).toBeNull();
    }
    expect(
      await upsertInsurancePolicy(client, "1", { ...basePolicy, endDate: "2026-02-30" }),
    ).toBeNull();
  });

  it("rejects boolean and blank policy amounts", async () => {
    expect(
      await upsertInsurancePolicy(client, "1", { ...basePolicy, monthlyPremium: true }),
    ).toBeNull();
    expect(
      await upsertInsurancePolicy(client, "1", { ...basePolicy, monthlyPremium: "   " }),
    ).toBeNull();
    expect(await upsertInsurancePolicy(client, "1", { ...basePolicy, coverage: true })).toBeNull();
    expect(
      await upsertInsurancePolicy(client, "1", { ...basePolicy, deductible: "  " }),
    ).toBeNull();
  });

  it("rejects boolean and blank credit scores", async () => {
    for (const score of [true, false, null, "", "   "]) {
      expect(await addCreditScore(client, "1", { date: "2026-01-01", score })).toBeNull();
    }
    expect(await addCreditScore(client, "1", { date: "2026-02-30", score: 700 })).toBeNull();
  });
});
