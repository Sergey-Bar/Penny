import { describe, expect, it } from "vitest";
import {
  SURTAX,
  TAX_FORMS,
  TAX_SOURCES,
  capitalGainsRate,
  defaultTaxProfile,
  estimateSale,
  estimateYear,
  offsetLosses,
  taxForm,
  taxSource,
  whatIfSell,
  type TaxProfile,
} from "@/lib/tax-center";
import { IL } from "@/lib/il-defaults";

const profile = (over: Partial<TaxProfile> = {}): TaxProfile => ({
  ...defaultTaxProfile(2026),
  ...over,
});

const sale = {
  acquiredAt: "2024-01-10",
  soldAt: "2026-02-01",
  costIls: 10_000,
  proceedsIls: 14_000,
  cpiFactor: 1.1,
};

describe("capital gains estimate", () => {
  it("uses 25% for an individual and 30% for a substantial shareholder", () => {
    expect(capitalGainsRate(profile())).toBe(IL.capitalGainsTax);
    expect(capitalGainsRate(profile({ substantialShareholder: true }))).toBe(0.3);
  });

  it("shows nominal, indexed and real gain and the estimated tax", () => {
    const result = estimateSale(profile(), sale);
    expect(result.nominalGain).toBe(4_000);
    expect(result.indexedCost).toBe(11_000);
    expect(result.realGain).toBe(3_000);
    expect(result.taxableGain).toBe(3_000);
    expect(result.baseTax).toBe(750);
    expect(result.surtax).toBe(0);
    expect(result.estimatedTax).toBe(750);
    expect(result.netCash).toBe(13_250);
    expect(result.range.low).toBeLessThanOrEqual(result.estimatedTax);
    expect(result.range.high).toBeGreaterThanOrEqual(result.estimatedTax);
    expect(result.assumptions.join(" ")).not.toMatch(/\bshould\b/);
  });

  it("subtracts fees and applies foreign tax credit", () => {
    const result = estimateSale(profile(), {
      ...sale,
      feesIls: 100,
      foreignTaxCreditIls: 200,
    });
    expect(result.nominalGain).toBe(3_900);
    expect(result.realGain).toBe(2_900);
    expect(result.foreignCredit).toBe(200);
    expect(result.estimatedTax).toBe(525);
  });

  it("adds surtax only above the annual threshold", () => {
    const big = estimateSale(profile(), {
      ...sale,
      costIls: 100_000,
      proceedsIls: 1_000_000,
    });
    expect(big.taxableGain).toBe(890_000);
    expect(big.surtax).toBeGreaterThan(0);
    expect(big.estimatedTax).toBeGreaterThan(big.baseTax);

    const near = estimateSale(profile({ otherAnnualIncome: SURTAX.threshold - 1 }), {
      ...sale,
      costIls: 100_000,
      proceedsIls: 100_100,
    });
    expect(near.surtax).toBe(0);
  });

  it("uses the loss carry-forward and keeps the rest for next year", () => {
    const result = estimateSale(profile({ carryForwardLoss: 5_000 }), sale);
    expect(result.usedLoss).toBe(3_000);
    expect(result.taxableGain).toBe(0);
    expect(result.remainingLoss).toBe(2_000);
    expect(result.estimatedTax).toBe(0);
  });

  it("never taxes a loss and never goes below zero", () => {
    const result = estimateSale(profile(), {
      ...sale,
      proceedsIls: 5_000,
    });
    expect(result.realGain).toBeLessThan(0);
    expect(result.taxableGain).toBe(0);
    expect(result.estimatedTax).toBe(0);
  });
});

describe("loss offset", () => {
  it("uses current and carried losses in order", () => {
    expect(offsetLosses(1_000, 400, 300)).toEqual({
      gains: 1_000,
      losses: 400,
      carryForwardIn: 300,
      usedLoss: 700,
      taxableGain: 300,
      carryForwardOut: 0,
    });
    expect(offsetLosses(500, 0, 900)).toMatchObject({
      taxableGain: 0,
      carryForwardOut: 400,
    });
  });
});

describe("what if I sell", () => {
  it("compares selling now with a later sale under stated assumptions", () => {
    const result = whatIfSell(profile(), sale, {
      years: 2,
      annualReturnPct: 10,
      annualCpiPct: 2.5,
    });
    expect(result.keepNow).toBeGreaterThan(0);
    expect(result.keepLater).toBeGreaterThan(result.keepNow);
    expect(result.laterTax).toBeGreaterThan(result.estimatedTax);
    expect(result.tradeOff).toMatch(/under these assumptions/i);
    expect(result.tradeOff).not.toMatch(/\bshould\b/);
  });

  it("clamps excessive withholding and ignores non-finite later years", () => {
    const withheld = estimateSale(profile(), { ...sale, withholdingPct: 150 });
    expect(withheld.withholding).toBe(3_000);
    const result = whatIfSell(profile(), sale, {
      years: Number.NaN,
      annualReturnPct: 10,
      annualCpiPct: 2,
    });
    expect(Number.isFinite(result.keepLater)).toBe(true);
    expect(Number.isFinite(result.laterTax)).toBe(true);
  });
});

describe("annual estimate and forms", () => {
  it("estimates the year and returns a range", () => {
    const year = estimateYear(profile({ carryForwardLoss: 100 }), 5_000, 1_000);
    expect(year.offset.usedLoss).toBe(1_100);
    expect(year.estimatedTax).toBe((5_000 - 1_100) * 0.25);
    expect(year.range.low).toBeLessThanOrEqual(year.estimatedTax);
  });

  it("ignores negative other annual income when placing gains in the surtax band", () => {
    const year = estimateYear(profile({ otherAnnualIncome: -1_000_000 }), 800_000, 0);
    expect(year.estimatedTax).toBe(200_000 + 2_353.2);
  });

  it("has every form with a purpose, documents, year, link and review flag", () => {
    for (const form of TAX_FORMS) {
      expect(form.title).toBeTruthy();
      expect(form.purpose).toBeTruthy();
      expect(form.eligibility.length).toBeGreaterThan(0);
      expect(form.documents.length).toBeGreaterThan(0);
      expect(form.url).toMatch(/^https:\/\//);
      expect(form.year).toBe(IL.year);
      expect(typeof form.reviewed).toBe("boolean");
      expect(taxForm(form.code)).toBe(form);
    }
    expect(taxForm("missing")).toBeNull();
  });

  it("sources every rate with a year and a checked date", () => {
    for (const source of TAX_SOURCES) {
      expect(source.year).toBe(IL.year);
      expect(source.checkedOn).toBeTruthy();
      expect(source.url).toMatch(/^https:\/\//);
    }
    expect(taxSource("surtax")?.title).toContain("Surtax");
    expect(SURTAX.rate).toBe(0.03);
  });
});
