import { describe, expect, it } from "vitest";
import { projectPortfolio } from "@/lib/investment-projection";

describe("investment projection", () => {
  it("compounds monthly with end-of-month contributions", () => {
    const result = projectPortfolio({
      currentValue: 10000,
      monthlyContribution: 1000,
      annualReturnPct: 0,
      years: 2,
    });
    expect(result.finalValue).toBe(34000);
    expect(result.contributed).toBe(34000);
    expect(result.growth).toBe(0);
    expect(result.points).toHaveLength(3);
    expect(result.points.at(-1)).toMatchObject({ year: 2, value: 34000 });
  });

  it("separates growth from contributions", () => {
    const result = projectPortfolio({
      currentValue: 10000,
      monthlyContribution: 500,
      annualReturnPct: 7,
      years: 10,
    });
    expect(result.finalValue).toBeGreaterThan(result.contributed);
    expect(result.growth).toBeCloseTo(result.finalValue - result.contributed, 2);
    expect(result.points.at(-1)?.year).toBe(10);
  });

  it("clamps years and negative money", () => {
    expect(
      projectPortfolio({
        currentValue: -5,
        monthlyContribution: -1,
        annualReturnPct: 5,
        years: -3,
      }),
    ).toMatchObject({
      finalValue: 0,
      contributed: 0,
      growth: 0,
    });
    expect(
      projectPortfolio({
        currentValue: 0,
        monthlyContribution: 0,
        annualReturnPct: 5,
        years: 100,
      }).points.at(-1)?.year,
    ).toBe(60);
  });

  it("keeps non-finite inputs and returns below -100% finite", () => {
    const loss = projectPortfolio({
      currentValue: 1_000,
      monthlyContribution: 0,
      annualReturnPct: -150,
      years: 1,
    });
    expect(loss.finalValue).toBe(0);
    expect(loss.contributed).toBe(1_000);
    expect(loss.growth).toBe(-1_000);
    const missing = projectPortfolio({
      currentValue: Number.NaN,
      monthlyContribution: Number.NaN,
      annualReturnPct: Number.NaN,
      years: Number.NaN,
    });
    expect(missing).toMatchObject({ finalValue: 0, contributed: 0, growth: 0 });
  });
});
