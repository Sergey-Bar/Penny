import { describe, expect, it } from "vitest";
import { safeToSpendForToday } from "@/lib/safe-to-spend-v3";

const summary = {
  accounts: [{ balance: "100.00", currency: "ILS" }],
  month: { expense: 0 },
  budgetsTotal: 0,
  goals: { saved: 0, target: 0 },
};

describe("Today's safe-to-spend view", () => {
  it.each([
    {
      reason: "a foreign asset",
      accounts: [...summary.accounts, { balance: "10.00", currency: "USD" }],
    },
    {
      reason: "a foreign liability",
      accounts: [{ balance: "-10.00", currency: "EUR" }, ...summary.accounts],
    },
    { reason: "only foreign accounts", accounts: [{ balance: "100.00", currency: "USD" }] },
    { reason: "a blank currency", accounts: [{ balance: "100.00", currency: "" }] },
    { reason: "a missing currency", accounts: [{ balance: "100.00" }] },
  ])("withholds the ILS estimate for $reason", ({ accounts }) => {
    expect(safeToSpendForToday({ ...summary, accounts }, "2026-12-01")).toBeNull();
  });

  it("keeps the balance and commitments exact to the agora, including padded SQL amounts", () => {
    expect(
      safeToSpendForToday(
        {
          accounts: [
            { balance: "0.100000", currency: "ils" },
            { balance: "0.20", currency: "ILS" },
          ],
          month: { expense: "0.10" },
          budgetsTotal: "0.3000",
          goals: { saved: "0.10", target: "0.1900" },
        },
        "2026-12-31",
      ),
    ).toMatchObject({
      balance: 0.3,
      committed: 0.2,
      goals: 0.09,
      available: 0.01,
      perDay: 0.01,
    });
  });

  it("subtracts remaining budget and goal commitments and spreads over the days left", () => {
    const view = safeToSpendForToday(
      {
        accounts: [
          { balance: "12000.50", currency: "ILS" },
          { balance: -500, currency: "ILS" },
        ],
        month: { expense: 2000 },
        budgetsTotal: 5000,
        goals: { saved: 1000, target: 4000 },
      },
      "2026-12-21",
    );
    expect(view).toMatchObject({
      overspent: false,
      available: 5500.5,
      perDay: 500.04,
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
        accounts: [{ balance: 1000, currency: "ILS" }],
        month: { expense: 500 },
        budgetsTotal: 3000,
        goals: { saved: 0, target: 5000 },
      },
      "2026-12-01",
    );
    expect(view).toMatchObject({
      overspent: true,
      available: 0,
      perDay: 0,
      balance: 1000,
      committed: 2500,
      goals: 5000,
      daysRemaining: 31,
    });
  });

  it("withholds the estimate on malformed amounts or dates", () => {
    expect(safeToSpendForToday(summary, "bad-date")).toBeNull();
    expect(safeToSpendForToday({ ...summary, month: { expense: "NaN" } }, "2026-12-01")).toBeNull();
    expect(safeToSpendForToday({ ...summary, budgetsTotal: "1.001" }, "2026-12-01")).toBeNull();
  });
});
