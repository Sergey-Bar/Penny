import { describe, expect, it } from "vitest";
import { sanitizeOverrides } from "@penny/db";

describe("v3 planning overrides strict numeric parsing", () => {
  it("drops booleans and blank strings instead of coercing to 0 or 1", () => {
    expect(
      sanitizeOverrides({
        salary: { grossMonthly: true, creditPoints: "  ", pensionPct: false },
        rent: "   ",
        simulation: { initial: true, goal: "" },
      }),
    ).toEqual({});
  });

  it("keeps valid numbers and numeric strings", () => {
    expect(
      sanitizeOverrides({
        salary: { grossMonthly: "22000", pensionPct: 500 },
        simulation: { years: -4 },
      }),
    ).toEqual({
      salary: { grossMonthly: 22000, pensionPct: 100 },
      simulation: { years: 0 },
    });
  });
});
