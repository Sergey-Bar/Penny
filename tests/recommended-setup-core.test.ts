import { describe, expect, it } from "vitest";
import { clampPayday, recommendedSetupVersion } from "../packages/core/src/recommended-setup";

describe("recommended setup numeric parsing", () => {
  it("does not coerce booleans or whitespace into payday/version values", () => {
    expect(clampPayday(true, 10)).toBe(10);
    expect(clampPayday(" ", 10)).toBe(10);
    expect(clampPayday("12", 10)).toBe(12);
    expect(recommendedSetupVersion(true)).toBe(0);
    expect(recommendedSetupVersion(" ")).toBe(0);
    expect(recommendedSetupVersion("3")).toBe(3);
  });
});
