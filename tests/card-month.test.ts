import { describe, it, expect } from "vitest";
import {
  cardBillingMonth,
  cardBillingPeriod,
  cardMonthTotals,
  nextChargeDate,
  parseCardCycle,
} from "@/lib/card-month";

describe("card billing month (DB-07)", () => {
  const cycle = { chargeDay: 15, postingDays: 0 };

  it("keeps a purchase on or before the charge day in the same month", () => {
    expect(cardBillingMonth("2026-01-15", cycle)).toBe("2026-01");
    expect(cardBillingMonth("2026-01-01", cycle)).toBe("2026-01");
  });

  it("moves a purchase after the cut-off to the next cycle", () => {
    expect(cardBillingMonth("2026-01-16", cycle)).toBe("2026-02");
    expect(cardBillingMonth("2026-12-31", cycle)).toBe("2027-01");
  });

  it("counts the posting delay when it crosses the charge day", () => {
    expect(cardBillingMonth("2026-01-12", { chargeDay: 15, postingDays: 3 })).toBe("2026-01");
    expect(cardBillingMonth("2026-01-13", { chargeDay: 15, postingDays: 3 })).toBe("2026-02");
  });

  it("clamps an out-of-range charge day and posting delay", () => {
    expect(cardBillingMonth("2026-01-31", { chargeDay: 31, postingDays: 99 })).toBe("2026-03");
  });

  it("returns the period between two charge days", () => {
    expect(cardBillingPeriod({ chargeDay: 15, postingDays: 0 }, "2026-02")).toEqual({
      from: "2026-01-16",
      to: "2026-02-15",
      chargeDate: "2026-02-15",
    });
  });

  it("groups purchases per billing month, skips invalid rows and rounds", () => {
    const rows = cardMonthTotals(
      [
        { date: "2026-01-10", amount: 10.01 },
        { date: "2026-01-20", amount: 5 },
        { date: "2026-01-21", amount: 2.5 },
        { date: "not-a-date", amount: 99 },
        { date: "2026-01-22", amount: Number.NaN },
      ],
      cycle,
    );
    expect(rows).toEqual([
      { month: "2026-01", total: 10.01, count: 1 },
      { month: "2026-02", total: 7.5, count: 2 },
    ]);
  });

  it("finds the next charge date on, before and after the charge day", () => {
    expect(nextChargeDate({ chargeDay: 15, postingDays: 0 }, "2026-02-15")).toBe("2026-02-15");
    expect(nextChargeDate({ chargeDay: 15, postingDays: 0 }, "2026-02-16")).toBe("2026-03-15");
    expect(nextChargeDate({ chargeDay: 15, postingDays: 0 }, "2026-02-01")).toBe("2026-02-15");
  });

  it("rejects an impossible cycle with a message", () => {
    expect(parseCardCycle({ chargeDay: 0, postingDays: 0 })).toBe("chargeDay must be 1-28");
    expect(parseCardCycle({ chargeDay: 29, postingDays: 0 })).toBe("chargeDay must be 1-28");
    expect(parseCardCycle({ chargeDay: 15, postingDays: 31 })).toBe("postingDays must be 0-30");
    expect(parseCardCycle({ chargeDay: 15, postingDays: 2 })).toEqual({
      chargeDay: 15,
      postingDays: 2,
    });
    expect(parseCardCycle({ chargeDay: true, postingDays: 0 })).toContain("1-28");
    expect(parseCardCycle({ chargeDay: 15, postingDays: "  " })).toContain("0-30");
  });
});
