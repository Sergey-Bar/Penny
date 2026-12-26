import { describe, expect, it } from "vitest";
import {
  accountantPackageCsv,
  businessRange,
  businessReportCsv,
  type AccountantCsvInput,
  type BusinessReportCsvInput,
} from "@/lib/business-export";

const report: BusinessReportCsvInput = {
  rows: [
    {
      date: "2026-12-01",
      description: "Office supplies",
      account: "Business",
      category: "Office",
      kind: "expense",
      charged: 117,
      business: 117,
      pct: 100,
    },
  ],
  expenses: 117,
  income: 0,
};

describe("business export helpers", () => {
  it("resolves explicit and default reporting ranges", () => {
    const explicit = businessRange(
      new URL("https://example.test/export?from=2026-01-01&to=2026-03-31"),
      "2026-12-20",
    );
    expect(explicit).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    const defaults = businessRange(new URL("https://example.test/export?from=bad"), "2026-12-20");
    expect(defaults).toEqual({ from: "2026-01-01", to: "2026-12-20" });
    expect(
      businessRange(
        new URL("https://example.test/export?from=2026-02-30&to=2026-03-31"),
        "2026-12-20",
      ),
    ).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    expect(
      businessRange(
        new URL("https://example.test/export?from=2026-04-01&to=2026-01-01"),
        "2026-12-20",
      ),
    ).toEqual({ from: "2026-01-01", to: "2026-04-01" });
  });

  it("serializes business rows and totals as CSV", () => {
    const csv = businessReportCsv(report);
    expect(csv).toContain("Office supplies");
    expect(csv).toContain("117");
    expect(csv).toContain('סה""כ');
    expect(csv.split(/\r?\n/).length).toBeGreaterThanOrEqual(4);
  });

  it("builds the accountant package with rows, VAT summary and document manifest", () => {
    const pkg: AccountantCsvInput = {
      from: "2026-12-01",
      to: "2026-12-31",
      reserve: 350,
      note: "Prepared for an accountant.",
      report,
      vat: {
        from: "2026-12-01",
        to: "2026-12-31",
        rate: 0.18,
        source: { year: 2026, checkedAt: "2026-12-08" },
        output: { net: 1000, vat: 180 },
        input: { net: 100, vat: 18 },
        payable: 162,
        carryForward: 0,
      },
      documents: [
        {
          id: 5,
          name: "invoice.pdf",
          kind: "invoice",
          status: "filed",
          createdAt: "2026-12-02 10:00:00",
        },
      ],
    };
    const csv = accountantPackageCsv(pkg);
    expect(csv).toContain("Business rows");
    expect(csv).toContain("Office supplies");
    expect(csv).toContain("VAT summary");
    expect(csv).toContain("invoice.pdf");
    expect(csv).toContain("Prepared for an accountant.");
  });
});
