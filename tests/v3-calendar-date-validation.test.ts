import { describe, expect, it } from "vitest";
import {
  addChildSupportPayment,
  createCareCost,
  createChildSupport,
  createTaxDividend,
  createTaxLot,
  type SqlClient,
} from "@penny/db";

const client = {} as unknown as SqlClient;
const impossibleDates = ["2026-02-30", "2026-04-31", "2026-13-01"];

describe("v3 repository calendar date validation", () => {
  it.each(impossibleDates)("rejects %s in child support and care costs", async (date) => {
    expect(
      await createChildSupport(client, "1", {
        payer: "Dana",
        recipient: "Noa",
        startDate: date,
        baseMonthly: 1000,
        annualIndexPct: 0,
      }),
    ).toBeNull();
    expect(await addChildSupportPayment(client, "1", 1, { paidAt: date, amount: 100 })).toBe(false);
    expect(await createCareCost(client, "1", { person: "Dana", date, amount: 100 })).toBeNull();
  });

  it.each(impossibleDates)("rejects %s in tax lots and dividends", async (date) => {
    expect(
      await createTaxLot(client, "1", {
        name: "Fund",
        acquiredAt: date,
        quantity: 1,
        costIls: 100,
      }),
    ).toBeNull();
    expect(
      await createTaxDividend(client, "1", { name: "Fund", paidAt: date, grossIls: 100 }),
    ).toBeNull();
  });
});
