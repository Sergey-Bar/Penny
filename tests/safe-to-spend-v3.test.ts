import { describe, expect, it } from "vitest";
import { safeToSpendForToday } from "@/lib/safe-to-spend-v3";

const zeroes = {
  available: 0,
  perDay: 0,
  overspent: false,
  balance: 0,
  committed: 0,
  goals: 0,
  buffer: 0,
  daysRemaining: 0,
  daysInMonth: 0,
};

describe("Today's safe-to-spend view", () => {
  it("subtracts remaining budget and goal commitments and spreads over the days left", () => {
    const view = safeToSpendForToday(
      {
        accounts: [{ balance: "12000.50" }, { balance: -500 }],
        month: { expense: 2000 },
        budgetsTotal: 5000,
        goals: { saved: 1000, target: 4000 },
      },
      "2026-12-21",
    );
    expect(view.overspent).toBe(false);
    expect(view.available).toBe(5500.5);
    expect(view.perDay).toBe(500.04);
    expect(view).toMatchObject({
      balance: 11500.5,
      committed: 3000,
      goals: 3000,
      buffer: 0,
      daysRemaining: 11,
      daysInMonth: 31,
    });
  });

  it("flags overspend and returns zero spendable", () => {
    const view = safeToSpendForToday(
      {
        accounts: [{ balance: 1000 }],
        month: { expense: 500 },
        budgetsTotal: 3000,
        goals: { saved: 0, target: 5000 },
      },
      "2026-12-01",
    );
    expect(view.overspent).toBe(true);
    expect(view.available).toBe(0);
    expect(view.perDay).toBe(0);
    expect(view).toMatchObject({ balance: 1000, committed: 2500, goals: 5000, daysRemaining: 31 });
  });

  it("tolerates malformed numbers and dates", () => {
    expect(
      safeToSpendForToday(
        {
          accounts: [{ balance: "not-a-number" }],
          month: { expense: "nan" },
          budgetsTotal: 0,
          goals: { saved: 0, target: 0 },
        },
        "bad-date",
      ),
    ).toEqual(zeroes);
    expect(
      safeToSpendForToday(
        {
          accounts: [{ balance: "NaN" }],
          month: { expense: "NaN" },
          budgetsTotal: 0,
          goals: { saved: 0, target: 0 },
        },
        "2026-12-01",
      ),
    ).toEqual({ ...zeroes, daysRemaining: 31, daysInMonth: 31 });
  });
});
