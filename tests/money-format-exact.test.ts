import { describe, expect, it } from "vitest";
import { compactShekels, fmt, roundCents, roundSums, shekels, signedShekels } from "@/lib/money";

const LRI = "\u2066";
const PDI = "\u2069";
const MINUS = "−";
const ILS = "₪";

describe("money formatting exact strings", () => {
  it("formats both locales and digit counts", () => {
    expect(fmt(1234.5, "en")).toBe("1,235");
    expect(fmt(1234.5, "en", 2)).toBe("1,234.50");
    expect(fmt(1234.5, "he")).toBe("1,235");
    expect(fmt(1234.5, "he", 2)).toBe("1,234.50");
  });

  it("wraps shekels in LTR isolates and uses a true minus", () => {
    expect(shekels(1234, "en")).toBe(`${LRI}${ILS}1,234${PDI}`);
    expect(shekels(-1234, "en")).toBe(`${LRI}${MINUS}${ILS}1,234${PDI}`);
    expect(shekels(-12.5, "he")).toBe(`${LRI}${MINUS}${ILS}13${PDI}`);
  });

  it("keeps the sign for positive, negative and zero signed amounts", () => {
    expect(signedShekels(12, "en")).toBe(`${LRI}+${ILS}12${PDI}`);
    expect(signedShekels(-12, "en")).toBe(`${LRI}${MINUS}${ILS}12${PDI}`);
    expect(signedShekels(0, "en")).toBe(`${LRI}${ILS}0${PDI}`);
    expect(signedShekels(12.34, "en", 2)).toBe(`${LRI}+${ILS}12.34${PDI}`);
  });

  it("formats compact amounts without direction marks", () => {
    expect(compactShekels(12_300, "en")).toBe(`${LRI}${ILS}12.3K${PDI}`);
    expect(compactShekels(2_700_000, "en")).toBe(`${LRI}${ILS}2.7M${PDI}`);
    expect(compactShekels(-2_700_000, "en")).toBe(`${LRI}${MINUS}${ILS}2.7M${PDI}`);
    const hebrew = compactShekels(12_300, "he");
    expect(hebrew.startsWith(`${LRI}${ILS}`)).toBe(true);
    expect(hebrew.endsWith(PDI)).toBe(true);
    expect(hebrew).not.toMatch(/[\u200e\u200f]/);
  });
});

describe("rounding", () => {
  it("rounds half up through float noise", () => {
    expect(roundCents(1.005)).toBe(1.01);
    expect(roundCents(2.675)).toBe(2.68);
    expect(roundCents(-1.005)).toBe(-1.01);
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
    expect(roundCents(0)).toBe(0);
    expect(roundCents(Number.NaN)).toBe(0);
    expect(roundCents(Infinity)).toBe(0);
  });

  it("rounds named fields in place and ignores non-numbers", () => {
    const rows = [
      { a: 1.005, b: "x", c: Number.NaN, d: -2.675 },
      { a: 0.1 + 0.2, b: 2.675, c: 1, d: 0 },
    ];
    expect(roundSums(rows, "a", "b", "c", "d")).toBe(rows);
    expect(rows).toEqual([
      { a: 1.01, b: "x", c: 0, d: -2.68 },
      { a: 0.3, b: 2.68, c: 1, d: 0 },
    ]);
  });

  it("supports a single row and a null row", () => {
    const one = { a: 1.005 };
    expect(roundSums(one, "a")).toBe(one);
    expect(one.a).toBe(1.01);
    expect(roundSums(null as never, "a")).toBeNull();
  });
});
