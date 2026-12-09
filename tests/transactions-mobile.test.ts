import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("src/components/transactions/transactions-page.tsx", "utf8");
const table = readFileSync("src/components/dashboard/transactions-table.tsx", "utf8");

describe("transactions on a phone (I22)", () => {
  it("hides the duplicate page header and the large totals below sm", () => {
    expect(page).toContain('<div className="max-sm:hidden">');
    expect(page).toContain("max-sm:hidden");
    expect(page).toContain("sm:hidden");
  });

  it("shows one compact net line and hides the count and week header", () => {
    expect(page).toContain('{t("sumNet")}');
    expect(page).toContain("signedShekels(summaryQuery.data.net, locale)");
    expect(table).toContain("max-sm:hidden");
    expect(table).toContain('className="max-sm:hidden"');
    expect(table).toContain('<tr className="max-sm:hidden">');
  });

  it("keeps the filters folded and the table header hidden", () => {
    expect(table).toContain('filtersOpen ? "" : "hidden"');
    expect(table).toContain('TableHeader className="max-sm:hidden"');
  });
});
