import { describe, expect, it } from "vitest";
import {
  addChildSupportPayment,
  createCareCost,
  createChildSupport,
  createExternalPayment,
  type SqlClient,
} from "@penny/db";

const client = {} as unknown as SqlClient;

describe("v3 household strict numeric validation", () => {
  it("rejects booleans and blank values in care costs", async () => {
    expect(
      await createCareCost(client, "1", {
        person: "Dana",
        date: "2026-01-01",
        amount: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      await createCareCost(client, "1", {
        person: "Dana",
        date: "2026-01-01",
        amount: "  " as unknown as number,
      }),
    ).toBeNull();
    expect(
      await createCareCost(client, "1", {
        person: "Dana",
        date: "2026-01-01",
        amount: 100,
        benefit: true as unknown as number,
      }),
    ).toBeNull();
  });

  it("rejects booleans and blank values in child support", async () => {
    expect(
      await createChildSupport(client, "1", {
        payer: "Dana",
        recipient: "Noa",
        startDate: "2026-01-01",
        baseMonthly: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      await createChildSupport(client, "1", {
        payer: "Dana",
        recipient: "Noa",
        startDate: "2026-01-01",
        baseMonthly: 100,
        annualIndexPct: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      await addChildSupportPayment(client, "1", 1, {
        paidAt: "2026-01-01",
        amount: true as unknown as number,
      }),
    ).toBe(false);
  });

  it("rejects booleans and blank values in external payments", async () => {
    expect(
      await createExternalPayment(client, "1", {
        description: "Care",
        paidBy: "Dana",
        date: "2026-01-01",
        amount: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      await createExternalPayment(client, "1", {
        description: "Care",
        paidBy: "Dana",
        date: "2026-01-01",
        amount: 100,
        householdSharePct: true as unknown as number,
      }),
    ).toBeNull();
  });
});
