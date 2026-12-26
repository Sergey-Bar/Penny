import { describe, expect, it } from "vitest";
import {
  foreignAmount,
  formatCompactNumber,
  formatCurrency,
  formatMoney,
  formatNumber,
  formatPercent,
  formatUnit,
} from "@/lib/money";

const LRI = String.fromCodePoint(0x2066);
const PDI = String.fromCodePoint(0x2069);
const iso = (s: string) => `${LRI}${s}${PDI}`;

describe("formatMoney", () => {
  it("resolves every locale shape", () => {
    expect(formatMoney(1234, { locale: "he-IL" })).toBe(iso("₪1,234"));
    expect(formatMoney(1234, { locale: "en-IL" })).toBe(iso("₪1,234"));
    expect(formatMoney(1234, { locale: "fr" })).toBe(iso("₪1\u202f234"));
    expect(formatMoney(1234, { locale: "" })).toBe(iso("₪1,234"));
    expect(formatMoney(1234)).toBe(iso("₪1,234"));
  });

  it("hides the amount but keeps sign, symbol and bullets", () => {
    expect(formatMoney(-42, { privacy: true })).toBe(iso("−₪•••"));
    expect(formatMoney(42, { currency: "USD", privacy: true })).toContain("$•••");
    expect(formatMoney(-42, { currency: "USD", privacy: true })).toContain("−$•••");
    expect(formatMoney(42, { currency: "ZZZZ", privacy: true })).toContain("ZZZZ•••");
    expect(formatMoney(42, { currency: "", privacy: true })).toBe(iso("•••"));
  });

  it("compacts shekels and foreign amounts", () => {
    expect(formatMoney(1_500_000, { compact: true })).toBe(iso("₪1.5M"));
    expect(formatMoney(-1_500_000, { compact: true })).toBe(iso("−₪1.5M"));
    expect(formatMoney(1_500, { currency: "USD", compact: true })).toContain("1.5K");
    expect(formatMoney(1_500, { currency: "ZZZZ", compact: true })).toContain("ZZZZ1.5K");
  });

  it("formats foreign currency and falls back for an unknown code", () => {
    expect(formatMoney(1234.5, { currency: "USD", locale: "en-US" })).toBe(iso("$1,234.50"));
    expect(formatMoney(-1234.5, { currency: "USD", digits: 0, locale: "en-US" })).toBe(
      iso("−$1,235"),
    );
    expect(formatMoney(10, { currency: "ZZZZ" })).toBe(iso("ZZZZ10.00"));
    expect(formatMoney(10, { currency: "" })).toBe(iso("10.00"));
    expect(formatMoney(10, { currency: "", locale: "en" })).toBe(iso("10.00"));
  });

  it("prints the plus sign only when asked", () => {
    expect(formatMoney(500, { sign: "always" })).toBe(iso("+₪500"));
    expect(formatMoney(500)).toBe(iso("₪500"));
    expect(formatMoney(0, { sign: "always" })).toBe(iso("₪0"));
  });
});

describe("plain number helpers", () => {
  it("formats numbers with default and explicit digits", () => {
    expect(formatNumber(1234.5, "en")).toBe("1,235");
    expect(formatNumber(1234.5, "he", 1)).toBe("1,234.5");
  });

  it("formats percentages, including the sign, inside an LTR isolate", () => {
    const iso = (text: string) => `\u2066${text}\u2069`;
    expect(formatPercent(12.34, "en")).toBe(iso("12.3%"));
    expect(formatPercent(-12.34, "en", 2)).toBe(iso("−12.34%"));
    expect(formatPercent(12.34, "en", 1, "always")).toBe(iso("+12.3%"));
    expect(formatPercent(0, "en", 1, "always")).toBe(iso("0.0%"));
  });

  it("compacts chart numbers and units in both locales", () => {
    expect(formatCompactNumber(1_500, "en")).toBe("1.5K");
    expect(formatCompactNumber(1_500, "he", 0)).toBe("2K");
    expect(formatCompactNumber(1_500_000, "ru-RU")).toContain("млн");
    expect(formatCompactNumber(1_500_000, "en-US")).toBe("1.5M");
    expect(formatUnit(3, "minute", "en")).toContain("3");
    expect(formatUnit(3, "minute", "he")).toContain("3");
    expect(formatUnit(3, "minute", "he-IL")).toBe(formatUnit(3, "minute", "he"));
  });

  it("formats compact numbers and units in the French and Russian locales", () => {
    expect(formatCompactNumber(1_500, "ru")).toContain("1,5");
    expect(formatCompactNumber(1_500, "fr")).toContain("1,5");
    expect(formatCompactNumber(1_500, "fr-FR")).toContain("1,5");
    expect(formatUnit(3, "minute", "ru")).toContain("3");
    expect(formatUnit(3, "minute", "fr")).toContain("3");
    expect(formatUnit(3, "minute", "fr-FR")).toContain("3");
  });
});

describe("formatCurrency", () => {
  it("formats shekels, foreign amounts, explicit digits and an unknown code", () => {
    expect(formatCurrency(1234.5)).toBe("₪1,234.50");
    expect(formatCurrency(1234.5, "USD")).toContain("1,234.50");
    expect(formatCurrency(1234.5, "ILS", undefined, 0)).toBe("₪1,235");
    expect(formatCurrency(1234.5, "USD", undefined, 0)).toContain("1,234.5");
    expect(formatCurrency(1234.5, "", undefined, 1)).toBe("1234.5 ");
  });

  it("formats shekels and foreign amounts in the Russian and French locales", () => {
    expect(formatCurrency(1234.5, "ILS", "ru")).toContain("₪");
    expect(formatCurrency(1234.5, "ILS", "fr")).toContain("₪");
    expect(formatCurrency(1234.5, "ILS", "fr-FR")).toContain("₪");
    expect(formatCurrency(1234.5, "USD", "ru")).toContain("234");
    expect(formatCurrency(1234.5, "USD", "fr")).toContain("234");
    expect(formatCurrency(1234.5, "USD", "fr-FR")).toContain("234");
  });
});

describe("foreignAmount", () => {
  it("returns null for missing, malformed, local and non-finite values", () => {
    expect(foreignAmount(10, null)).toBeNull();
    expect(foreignAmount(10, undefined)).toBeNull();
    expect(foreignAmount(10, "usd")).toBeNull();
    expect(foreignAmount(10, "ILS")).toBeNull();
    expect(foreignAmount(Number.NaN, "USD")).toBeNull();
    expect(foreignAmount(10, "ZZZ")).toContain("10.00");
  });

  it("formats a valid foreign amount", () => {
    expect(foreignAmount(12.5, "USD")).toBe("$12.50");
    expect(foreignAmount(-12.5, "EUR")).toContain("12.50");
  });
});
