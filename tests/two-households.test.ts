import { describe, expect, it } from "vitest";
import { modelTwoHouseholds } from "@/lib/two-households";

describe("two-household dry run", () => {
  it("splits shared costs and child support without losing a shekel", () => {
    const result = modelTwoHouseholds({
      incomeA: 10_000,
      incomeB: 6_000,
      sharedExpenses: 4_000,
      personalExpensesA: 2_000,
      personalExpensesB: 1_500,
      childSupport: 1_000,
      splitPctA: 60,
    });
    expect(result.a).toMatchObject({ shared: 2_400, supportPaid: 1_000, remaining: 4_600 });
    expect(result.b).toMatchObject({ shared: 1_600, supportReceived: 1_000, remaining: 3_900 });
    expect(result.combinedRemaining).toBe(8_500);
    expect(result.sharedA + result.sharedB).toBe(4_000);
  });

  it("clamps a bad split and ignores negative inputs", () => {
    const result = modelTwoHouseholds({
      incomeA: 1_000,
      incomeB: -50,
      sharedExpenses: 100,
      personalExpensesA: -10,
      personalExpensesB: 0,
      childSupport: -5,
      splitPctA: 200,
    });
    expect(result.sharedA).toBe(100);
    expect(result.b.income).toBe(0);
    expect(result.a.personal).toBe(0);
    expect(result.a.supportPaid).toBe(0);
  });
});
