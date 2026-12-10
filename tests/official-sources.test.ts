import { describe, expect, it } from "vitest";
import { OFFICIAL_SOURCES, officialSource, sourceLine, sourcesReviewed } from "@/lib/tax/sources";
import { SURTAX, TAX_FORMS, TAX_SOURCES } from "@/lib/tax-center";
import { FORM_161D_2026 } from "@/lib/form-161d";
import { NATIONAL_INSURANCE_2026 } from "@/lib/retirement-income";
import { PURCHASE_TAX_2026 } from "@/lib/housing";
import { IL } from "@/lib/il-defaults";

describe("official source review (D2/D3)", () => {
  it("every source has a primary URL, a date and a reviewer sign-off", () => {
    expect(sourcesReviewed()).toBe(true);
    expect(OFFICIAL_SOURCES.length).toBeGreaterThanOrEqual(13);
    for (const source of OFFICIAL_SOURCES) {
      expect(source.url, source.id).toMatch(
        /^https:\/\/(www\.)?(gov\.il|btl\.gov\.il|boi\.org\.il)\//,
      );
      expect(source.checkedOn, source.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(source.reviewed, source.id).toBe(true);
      expect(Object.keys(source.figures).length, source.id).toBeGreaterThan(0);
      expect(source.note, source.id).not.toBe("");
      expect(officialSource(source.id)).toBe(source);
    }
    expect(officialSource("missing")).toBeNull();
  });

  it("the module figures match the source table", () => {
    const surtax = officialSource("surtax-2026")!.figures;
    expect(surtax.rate).toBe(SURTAX.rate);
    expect(surtax.threshold).toBe(SURTAX.threshold);
    expect(SURTAX.reviewed).toBe(true);

    const form = officialSource("form-161d-2026")!.figures;
    expect(form.qualifyingPensionCeiling).toBe(FORM_161D_2026.qualifyingPensionCeiling);
    expect(form.exemptionRate).toBe(FORM_161D_2026.exemptionRate);
    expect(form.exemptBasket).toBe(976_005);
    expect(form.minimumAnnuityAfterConversion).toBe(FORM_161D_2026.minimumAnnuityAfterConversion);
    expect(FORM_161D_2026.reviewed).toBe(true);

    const ni = officialSource("national-insurance-old-age-2026")!.figures;
    expect(ni.baseMonthly).toBe(NATIONAL_INSURANCE_2026.baseMonthly);
    expect(ni.seniorityPerYear).toBe(NATIONAL_INSURANCE_2026.perYear);
    expect(ni.seniorityCap).toBe(NATIONAL_INSURANCE_2026.maxAddition);
    expect(NATIONAL_INSURANCE_2026.reviewed).toBe(true);

    expect(officialSource("purchase-tax-2026")!.figures.nonResidential).toBe("6%");
    expect(PURCHASE_TAX_2026.first.brackets[0].upTo).toBe(1_978_745);
    expect(PURCHASE_TAX_2026.additional.reviewed).toBe(true);
    expect(PURCHASE_TAX_2026.immigrant.reviewed).toBe(true);
    expect(PURCHASE_TAX_2026.non_residential.reviewed).toBe(true);

    expect(officialSource("vat-2026")!.figures.rate).toBe(IL.vat.rate);
  });

  it("the tax center and every form cite a reviewed source", () => {
    expect(TAX_SOURCES.every((source) => source.reviewed)).toBe(true);
    expect(TAX_FORMS.every((form) => form.reviewed)).toBe(true);
    expect(TAX_FORMS.every((form) => form.url.startsWith("https://www.gov.il/"))).toBe(true);
    expect(sourceLine("form-161d-2026")).toContain("checked 2026-12-08");
  });
});
