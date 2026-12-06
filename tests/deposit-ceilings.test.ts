import { describe, expect, it } from "vitest";
import { IL } from "@/lib/il-defaults";
import { depositCeilingFor, depositCeilingProgress } from "@/lib/tax-benefits";

describe("2026 deposit ceilings", () => {
  it("carries a year, a checked date and an official source for each product", () => {
    for (const product of [
      "investmentProvident",
      "studyFundEmployee",
      "studyFundSelfEmployed",
    ] as const) {
      const ceiling = depositCeilingFor(product);
      expect(ceiling.amount).toBeGreaterThan(0);
      expect(ceiling.source).toMatch(/^https:\/\/www\.gov\.il\//);
    }
    const progress = depositCeilingProgress({
      product: "investmentProvident",
      ytdDeposits: 0,
      yearEnd: "2026-12-31",
    });
    expect(progress.year).toBe(IL.depositCeilings.year);
    expect(progress.checkedOn).toBe(IL.depositCeilings.checkedOn);
  });

  it("reports a deposit that crosses the ceiling without hiding the excess", () => {
    const p = depositCeilingProgress({
      product: "investmentProvident",
      ytdDeposits: 90_000,
      yearEnd: "2026-12-31",
    });
    expect(p.ceiling).toBe(83_641);
    expect(p.remaining).toBe(0);
    expect(p.over).toBe(6_359);
    expect(p.crossed).toBe(true);
    expect(p.percent).toBe(100);
  });

  it("handles a partial year, both products and zero deposits", () => {
    expect(
      depositCeilingProgress({
        product: "studyFundSelfEmployed",
        ytdDeposits: 5_000,
        yearEnd: "2026-12-31",
      }),
    ).toMatchObject({
      ceiling: 20_566,
      remaining: 15_566,
      over: 0,
      crossed: false,
      yearEnd: "2026-12-31",
    });
    expect(depositCeilingFor("studyFundEmployee").amount).toBe(18_854);
    expect(
      depositCeilingProgress({
        product: "studyFundEmployee",
        ytdDeposits: 0,
        yearEnd: "2026-12-31",
      }),
    ).toMatchObject({ ceiling: 18_854, remaining: 18_854, percent: 0 });
  });

  it("accepts an explicit ceiling for a what-if scenario and clamps bad input", () => {
    const p = depositCeilingProgress({
      product: "investmentProvident",
      ceiling: 10_000,
      ytdDeposits: 12_500,
      yearEnd: "2026-12-31",
    });
    expect(p).toMatchObject({ ceiling: 10_000, over: 2_500, remaining: 0, percent: 100 });
    expect(
      depositCeilingProgress({
        product: "investmentProvident",
        ytdDeposits: Number.NaN,
        yearEnd: "2026-12-31",
      }).ytdDeposits,
    ).toBe(0);
  });
});
