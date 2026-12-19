import { describe, expect, it } from "vitest";
import { payoffPlan } from "@/lib/calculators";

describe("payoffPlan", () => {
  it("records a payoff month for each of two debts with the same name", () => {
    const plan = payoffPlan(
      [
        { name: "Card", balance: 1000, ratePct: 10, minPayment: 100 },
        { name: "Card", balance: 3000, ratePct: 5, minPayment: 100 },
      ],
      600,
      "avalanche",
    );
    expect(plan?.paidOff).toHaveLength(2);
    expect(plan?.paidOff[1].month).toBe(plan?.months);
  });
});
