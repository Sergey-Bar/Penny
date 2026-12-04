import { describe, expect, it } from "vitest";
import { normalizeMerchantV2 } from "@/lib/merchant-normalize";

describe("merchant normalization cross-product", () => {
  it.each([
    "PAYPAL*Coffee",
    "PP*Coffee",
    "SQ-Coffee",
    "SQUARE*Coffee",
    "STRIPE*Coffee",
    "SUMUP*Coffee",
    "WORLDPAY*Coffee",
    "ADYEN*Coffee",
    "CHECKOUT*Coffee",
    "GOOGLE PAY*Coffee",
    "APPLE PAY*Coffee",
    "PAYPAL #Coffee",
  ])("strips a processor with every separator: %s", (value) => {
    expect(normalizeMerchantV2(value)).toBe("coffee");
  });

  it.each([
    "Coffee Ltd",
    "Coffee Ltd.",
    "Coffee Limited",
    "Coffee Limited.",
    "Coffee LLC",
    "Coffee LLC.",
    "Coffee Inc",
    "Coffee Inc.",
    "Coffee Corp",
    "Coffee Corporation",
    "Coffee Co",
    "Coffee Co.",
    "Coffee Company",
    "Coffee GmbH",
    "Coffee BV",
    "Coffee NV",
    "Coffee SA",
    "Coffee SARL",
    "Coffee PLC",
    "Coffee Pte",
    'Coffee \u05d1\u05e2"\u05de',
    "Coffee \u05d1\u05e2\u05de",
  ])("strips every legal suffix: %s", (value) => {
    expect(normalizeMerchantV2(value)).toBe("coffee");
  });

  it.each([
    "Coffee Shop#12",
    "Coffee Shop #12",
    "Coffee Shop# 12",
    "Coffee Shop 12",
    "Coffee Store 12",
    "Coffee Branch 12",
    "Coffee No 12",
    "Coffee Number 12",
    "Coffee \u05e1\u05e0\u05d9\u05e3 12",
    "Coffee \u05d7\u05e0\u05d5\u05ea 12",
    "Coffee \u05e9\u05dc\u05d5\u05d7\u05d4 12",
    "Coffee \u05de\u05e1' 12",
    "Coffee #12",
  ])("strips every branch suffix: %s", (value) => {
    expect(normalizeMerchantV2(value)).toBe("coffee");
  });

  it.each([
    "Coffee 2026/3/1",
    "Coffee 1/2/26",
    "Coffee 2026.03.01",
    "Coffee 01.02.2026",
    "Coffee 20260301",
    "Coffee 01022026",
    "Coffee 2026-3-1 12",
  ])("strips every trailing date, then any number: %s", (value) => {
    expect(normalizeMerchantV2(value)).toBe("coffee");
  });

  it.each([
    "\u200eCoffee",
    "\u200fCoffee",
    "\u202aCoffee\u202e",
    "\u2066Coffee\u2069",
    "\u0591Coffee\u05c7",
  ])("removes every bidi/nikud boundary: %s", (value) => {
    expect(normalizeMerchantV2(value)).toBe("coffee");
  });

  it("collapses repeated whitespace", () => {
    expect(normalizeMerchantV2("  Coffee    Shop  ")).toBe("coffee shop");
  });
});
