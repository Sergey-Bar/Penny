import { describe, expect, it } from "vitest";
import {
  FORM_161D_2026,
  annualExemption,
  current161dYear,
  estimate161d,
  form161dChecklist,
  form161dSourceLine,
} from "@/lib/form-161d";

describe("Form 161d exemption estimate", () => {
  it("uses the 2026 official ceiling, rate and 180 multiplier", () => {
    expect(FORM_161D_2026).toMatchObject({
      year: 2026,
      qualifyingPensionCeiling: 9_430,
      exemptionRate: 0.575,
      capitalMultiplier: 180,
      maxMonthlyExemption: 5_422.25,
    });
    expect(
      estimate161d({
        monthlyPension: 10_000,
        serviceYears: 40,
        pastExemptSeverance: 0,
        pastExemptConversion: 0,
      }).basket,
    ).toBe(976_005);
  });

  it("leaves the full monthly exemption when nothing was withdrawn", () => {
    const result = estimate161d({
      monthlyPension: 10_000,
      serviceYears: 40,
      pastExemptSeverance: 0,
      pastExemptConversion: 0,
    });
    expect(result.monthlyExemption).toBe(5_422.25);
    expect(result.monthlyTaxable).toBe(4_577.75);
    expect(result.remainingBasket).toBe(976_005);
    expect(result.range.low).toBeLessThan(result.monthlyExemption);
    expect(result.range.high).toBeGreaterThanOrEqual(result.monthlyExemption);
    expect(result.warnings.join(" ")).toContain("Estimate only");
  });

  it("reduces the basket for past exempt severance with the 1.35 formula", () => {
    const withSeverance = estimate161d({
      monthlyPension: 12_000,
      serviceYears: 40,
      pastExemptSeverance: 550_000,
      pastExemptConversion: 0,
    });
    // 550,000 × 32/40 × 1.35 = 594,000; 976,005 − 594,000 = 382,005; / 180 = 2,122.25.
    expect(withSeverance.severanceReduction).toBe(594_000);
    expect(withSeverance.remainingBasket).toBe(382_005);
    expect(withSeverance.monthlyExemption).toBe(2_122.25);
    expect(withSeverance.monthlyTaxable).toBe(9_877.75);
    expect(withSeverance.warnings.join(" ")).toContain("1.35");

    const without = estimate161d({
      monthlyPension: 12_000,
      serviceYears: 40,
      pastExemptSeverance: 0,
      pastExemptConversion: 0,
    });
    expect(without.monthlyExemption).toBeGreaterThan(withSeverance.monthlyExemption);
  });

  it("caps the monthly exemption at the 57.5% rate on the actual pension", () => {
    const result = estimate161d({
      monthlyPension: 1_000,
      serviceYears: 20,
      pastExemptSeverance: 0,
      pastExemptConversion: 0,
    });
    expect(result.monthlyExemption).toBe(575);
    expect(result.monthlyTaxable).toBe(425);
    expect(result.effectiveRate).toBeCloseTo(0.575, 5);
  });

  it("reduces the basket one for one for an earlier exempt conversion", () => {
    const result = estimate161d({
      monthlyPension: 8_000,
      serviceYears: 20,
      pastExemptSeverance: 0,
      pastExemptConversion: 300_000,
    });
    expect(result.conversionReduction).toBe(300_000);
    expect(result.remainingBasket).toBe(676_005);
    expect(result.monthlyExemption).toBe(3_755.58);
    expect(result.conversionCapacity).toBe(676_005);
  });

  it("warns when a planned conversion is too large or leaves too small an annuity", () => {
    const result = estimate161d({
      monthlyPension: 5_500,
      serviceYears: 10,
      pastExemptSeverance: 0,
      pastExemptConversion: 0,
      plannedConversion: 1_000_000,
    });
    expect(result.warnings.join(" ")).toContain("larger than the remaining basket");
    expect(result.warnings.join(" ")).toContain("at least");
  });

  it("has a dated source, a checklist and the annual value", () => {
    const result = estimate161d({
      monthlyPension: 10_000,
      serviceYears: 30,
      pastExemptSeverance: 0,
      pastExemptConversion: 0,
    });
    expect(result.checklist.documents.length).toBeGreaterThanOrEqual(5);
    expect(result.checklist.steps.length).toBeGreaterThanOrEqual(5);
    expect(result.checklist.source).toMatch(/^https:\/\/www\.gov\.il/);
    expect(result.checklist.year).toBe(2026);
    expect(annualExemption(result)).toBe(result.monthlyExemption * 12);
    expect(form161dChecklist().timing).toContain("first annuity");
    expect(form161dSourceLine()).toContain("checked 2026-12-08");
    expect(current161dYear()).toBe(2026);
  });
});
