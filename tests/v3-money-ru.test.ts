import { describe, expect, it } from "vitest";
import {
  formatCompactNumber,
  formatCurrency,
  formatMoney,
  formatNumber,
  formatPercent,
  formatUnit,
} from "@/lib/money";

describe("Russian money and number formatting", () => {
  it("uses ru-RU grouping and currency for every formatter path", () => {
    expect(formatMoney(1234.5, { locale: "ru", digits: 2 })).toContain("1\u00a0234,50");
    expect(formatMoney(1234, { locale: "ru-RU" })).toContain("1\u00a0234");
    expect(formatMoney(-50, { locale: "ru", currency: "USD" })).toContain("50,00");
    expect(formatMoney(50, { locale: "ru", currency: "ZZZZ", digits: 2 })).toContain("ZZZZ");
    expect(formatMoney(50, { locale: "ru", privacy: true, currency: "USD" })).toContain("\u2022");
    expect(formatMoney(125000, { locale: "ru", compact: true })).toContain("125");
    expect(formatMoney(10, { locale: "" })).toContain("\u20AA");
    expect(formatNumber(1234.5, "ru", 1)).toBe("1\u00a0234,5");
    expect(formatPercent(12.5, "ru", 1)).toContain("12,5%");
  });

  it("keeps compact numbers and units localized in he/en/ru", () => {
    expect(formatCompactNumber(1500, "ru", 1)).toMatch(/\d/);
    expect(formatCompactNumber(1500, "he", 1)).toMatch(/\d/);
    expect(formatCompactNumber(1500, "en", 1)).toBe("1.5K");
    expect(formatUnit(3, "minute", "ru")).toContain("3");
    expect(formatUnit(3, "minute", "he")).toContain("3");
    expect(formatUnit(3, "minute", "en")).toContain("3");
  });

  it("formats formatCurrency for Russian and unchanged English defaults", () => {
    expect(formatCurrency(1234.5, "ILS", "ru", 2)).toBe("\u20AA1\u00a0234,50");
    expect(formatCurrency(1234.5, "ILS", "ru-RU", 2)).toBe("\u20AA1\u00a0234,50");
    expect(formatCurrency(1234.5, "ILS", "en-US", 2)).toBe("\u20AA1,234.50");
    expect(formatCurrency(1234.5, "ILS", undefined, 0)).toBe("\u20AA1,235");
    expect(formatCurrency(1234.5, "USD", "ru", 2)).toContain("1\u00a0234,50");
    expect(formatCurrency(1234.5, "USD", "en-US", 2)).toContain("1,234.50");
    expect(formatCurrency(12, "not-a-code", "ru", 2)).toBe("12.00 not-a-code");
  });
});
