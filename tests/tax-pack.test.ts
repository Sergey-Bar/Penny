import { describe, expect, it } from "vitest";
import { getTaxPack, vatDueDates } from "@/lib/tax-pack";
import { vatDueDates as coreVatDueDates } from "@penny/core/vat";
import { getTaxPack as getServerTaxPack } from "@/server/tax/packs";
import { IL } from "@/lib/il-defaults";

describe("tax pack", () => {
  it("exposes the dated VAT figures with sources", () => {
    const pack = getTaxPack(2026);
    expect(pack).toMatchObject({ year: 2026, vatRate: 0.18, vatDueDay: 15 });
    expect(pack?.sources.vat).toContain("gov.il");
  });

  it("dates the defaults and derives prime from the Bank of Israel rate", () => {
    expect(IL.checkedOn).toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
    expect(IL.primeRate).toBeCloseTo(IL.bankOfIsraelRate + 1.5);
    expect(getTaxPack(2026)?.checkedAt).toBe(IL.checkedOn);
  });

  it("falls back to the newest reviewed pack instead of leaving a year without figures", () => {
    const stale = getTaxPack(2027);
    expect(stale).toMatchObject({ year: 2027, status: "stale", vatRate: 0.18 });
    expect(stale.checkedAt).toBe("2026-12-04");
    expect(getTaxPack(2031)).toMatchObject({ year: 2027, status: "stale" });
  });

  it("carries a 2027 pack marked stale until the withholding tables are official", () => {
    expect(getServerTaxPack(2026)).toMatchObject({ year: 2026, status: "current" });
    const stale = getServerTaxPack(2027);
    expect(stale).toMatchObject({ year: 2027, status: "stale", vatRate: 0.18 });
    expect(stale.taxDeadlines).toContainEqual(expect.objectContaining({ date: "2027-05-31" }));
    // An unknown year still falls back to the newest reviewed pack.
    expect(getServerTaxPack(2031)).toMatchObject({ year: 2027, status: "stale" });
  });

  it("lists monthly VAT dates in the following month", () => {
    expect(vatDueDates(2026, "monthly").slice(0, 3)).toEqual([
      "2026-02-15",
      "2026-03-15",
      "2026-04-15",
    ]);
    expect(vatDueDates(2026, "monthly").at(-1)).toBe("2027-01-15");
    expect(coreVatDueDates(2026, "monthly", 0)[0]).toBe("2026-02-01");
    expect(coreVatDueDates(2026, "monthly", Number.NaN)[0]).toBe("2026-02-01");
  });

  it("lists bi-monthly VAT dates after each two-month period", () => {
    expect(vatDueDates(2026, "bi_monthly")).toEqual([
      "2026-03-15",
      "2026-05-15",
      "2026-07-15",
      "2026-09-15",
      "2026-11-15",
      "2027-01-15",
    ]);
  });
});
