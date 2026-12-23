import { describe, expect, it } from "vitest";
import { portfolioAnalytics } from "@/lib/portfolio-analytics";

describe("portfolio day change percentage", () => {
  it("measures the day move against yesterday's value, not today's", () => {
    const result = portfolioAnalytics([
      {
        id: 1,
        name: "Fund",
        symbol: null,
        type: "fund",
        currency: "ILS",
        valueIls: 110,
        changeDay: 0.1,
      },
    ]);
    expect(result.total).toBe(110);
    expect(result.dayChange.amount).toBe(10);
    expect(result.dayChange.pct).toBe(10);
  });

  it("skips an impossible -100% change instead of dividing by zero", () => {
    const result = portfolioAnalytics([
      {
        id: 1,
        name: "Fund",
        symbol: null,
        type: "fund",
        currency: "ILS",
        valueIls: 100,
        changeDay: -1,
      },
    ]);
    expect(result.dayChange.amount).toBe(0);
    expect(result.dayChange.pct).toBe(0);
    expect(result.dayChange.movers).toEqual([]);
  });
});
