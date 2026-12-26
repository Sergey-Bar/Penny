import { describe, expect, it } from "vitest";
import { parseHoldingEvent } from "@/lib/corporate-actions";
import { parseEquityGrant } from "@/lib/equity";
import { parseTradeInput } from "@/lib/holding-trades";
import { parsePersonLoanInput } from "@/lib/person-loans";
import { parseTrip } from "@/lib/trip";

describe("strict numeric input validation", () => {
  it("rejects coerced booleans and blank required numbers in trades/events", () => {
    expect(
      parseTradeInput({ date: "2026-01-05", kind: "buy", quantity: true, price: 10 }),
    ).toContain("quantity");
    expect(parseTradeInput({ date: "2026-01-05", kind: "buy", quantity: 1, price: "" })).toContain(
      "price",
    );
    expect(parseHoldingEvent({ date: "2026-01-05", kind: "dividend", price: true })).toContain(
      "price",
    );
    expect(
      parseHoldingEvent({ date: "2026-01-05", kind: "sell", quantity: 1, price: 1, fee: " " }),
    ).toContain("fee");
  });

  it("rejects boolean grant fields and bad cliff months", () => {
    const base = {
      kind: "rsu",
      company: "Acme",
      grantDate: "2026-01-05",
      totalUnits: 10,
      vestingMonths: 12,
    };
    expect(parseEquityGrant({ ...base, totalUnits: true })).toContain("totalUnits");
    expect(parseEquityGrant({ ...base, strike: false })).toContain("strike");
    expect(parseEquityGrant({ ...base, cliffMonths: true })).toContain("cliffMonths");
  });

  it("rejects coerced loan principal/amount and trip line booleans", () => {
    expect(
      parsePersonLoanInput({
        person: "Dana",
        direction: "lent",
        principal: true,
        startDate: "2026-01-05",
      }),
    ).toContain("principal");
    expect(
      parseTrip({
        start: "2026-01-05",
        end: "2026-01-08",
        travelers: 2,
        lines: { flights: true, lodging: "400" },
      })?.lines,
    ).toEqual({ lodging: 400 });
  });
});
