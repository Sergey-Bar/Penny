import { describe, expect, it } from "vitest";
import { finiteNumber, positiveIdString, safePositiveInt } from "@/server/lib/api-input";

describe("api input helpers", () => {
  it("accepts only decimal positive integers", () => {
    expect(safePositiveInt(7)).toBe(7);
    expect(safePositiveInt(" 7 ")).toBe(7);
    expect(safePositiveInt("0x7")).toBeNull();
    expect(safePositiveInt("1e3")).toBeNull();
    expect(safePositiveInt("+7")).toBeNull();
    expect(safePositiveInt("1.5")).toBeNull();
    expect(safePositiveInt(0)).toBeNull();
    expect(safePositiveInt(-2)).toBeNull();
    expect(safePositiveInt(true)).toBeNull();
    expect(safePositiveInt(Number.POSITIVE_INFINITY)).toBeNull();
    expect(safePositiveInt(Number.NaN)).toBeNull();
  });

  it("parses ids and finite numbers", () => {
    expect(positiveIdString("12")).toBe(12);
    expect(positiveIdString("012")).toBeNull();
    expect(positiveIdString("0x1")).toBeNull();
    expect(positiveIdString(null)).toBeNull();
    expect(finiteNumber(" 12.5 ")).toBe(12.5);
    expect(finiteNumber("-4.25")).toBe(-4.25);
    expect(finiteNumber(".5")).toBe(0.5);
    expect(finiteNumber(true)).toBeNull();
    expect(finiteNumber("  ")).toBeNull();
    for (const value of ["0x10", "1e3", "1_000", "+12", "Infinity", "12.", "1,000"])
      expect(finiteNumber(value)).toBeNull();
  });
});
