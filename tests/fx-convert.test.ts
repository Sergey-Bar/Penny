import { describe, expect, it } from "vitest";
import { convertToIls, displayMoney, fxGainLoss, normalizeCharge } from "@/lib/fx-convert";

const rates = {
  USD: [
    { date: "2026-05-01", close: 3.5 },
    { date: "2026-05-03", close: 3.6 },
  ],
};

describe("FX conversion", () => {
  it("uses the close on or before the date and preserves the sign", () => {
    expect(convertToIls(-100, "USD", rates, "2026-05-02")).toBe(-350);
    expect(convertToIls(10, "ILS", rates, "2026-05-02")).toBe(10);
  });

  it("returns null when no rate exists instead of zero", () => {
    expect(convertToIls(100, "USD", rates, "2026-04-30")).toBeNull();
    expect(convertToIls(100, "EUR", rates, "2026-05-02")).toBeNull();
  });

  it("normalizes a charge and keeps the foreign amount when the rate is missing", () => {
    expect(normalizeCharge(-100, "usd", rates, "2026-05-02")).toEqual({
      chargedAmount: -350,
      chargedCurrency: "ILS",
      missingRate: false,
    });
    expect(normalizeCharge(-100, "EUR", rates, "2026-05-02")).toEqual({
      chargedAmount: -100,
      chargedCurrency: "EUR",
      missingRate: true,
    });
    expect(normalizeCharge(50, "ILS", rates, "2026-05-02")).toEqual({
      chargedAmount: 50,
      chargedCurrency: "ILS",
      missingRate: false,
    });
  });

  it("describes both sides of a display amount", () => {
    expect(displayMoney(-20, "usd", rates, "2026-05-03")).toEqual({
      original: -20,
      currency: "USD",
      ils: -72,
      rate: 3.6,
      rateDate: "2026-05-03",
      missingRate: false,
    });
    expect(displayMoney(-20, "USD", rates, "2026-04-30")).toMatchObject({
      ils: null,
      rate: null,
      rateDate: null,
      missingRate: true,
    });
    expect(displayMoney(50, "ILS", rates, "2026-05-01")).toMatchObject({ ils: 50, rate: 1 });
  });

  it("computes FX gain only with both original cost and value", () => {
    expect(fxGainLoss(1000, 1200, 3.7, 3.5)).toBe(940);
    expect(fxGainLoss(null, 1200, 3.7, 3.5)).toBeNull();
    expect(fxGainLoss(1000, 1200, null, 3.5)).toBeNull();
  });
});
