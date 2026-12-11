import { describe, expect, it } from "vitest";
import { reserveDuty } from "@/lib/reserve-duty";

describe("reserve duty", () => {
  it("separates the grant, tax, pension, lost income and cash gap", () => {
    expect(
      reserveDuty({
        days: 10,
        dailyPay: 1000,
        dailyGrant: 500,
        taxRate: 0.2,
        pensionRate: 0.1,
        monthlyIncome: 8000,
        monthlyExpenses: 12000,
      }),
    ).toEqual({
      grossGrant: 5000,
      tax: 1000,
      pension: 500,
      netGrant: 3500,
      lostIncome: 10000,
      cashGap: 6500,
      reserveMonthGap: 500,
    });
  });

  it("clamps negative and non-finite input to zero", () => {
    const r = reserveDuty({
      days: -1,
      dailyPay: Number.NaN,
      dailyGrant: -5,
      taxRate: 2,
      pensionRate: -1,
      monthlyIncome: -1,
      monthlyExpenses: -1,
    });
    expect(r.grossGrant).toBe(0);
    expect(r.netGrant).toBe(0);
    expect(r.cashGap).toBe(0);
  });
});
