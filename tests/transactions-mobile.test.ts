import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("src/components/transactions/transactions-page.tsx", "utf8");
const table = readFileSync("src/components/dashboard/transactions-table.tsx", "utf8");

describe("transactions on a phone (I22)", () => {
  it("keeps one page header and hides the large totals below sm", () => {
    expect(page.match(/<PageHeader/g)).toHaveLength(1);
    expect(page).toContain("max-sm:hidden");
    expect(page).toContain("sm:hidden");
  });

  it("shows one compact net line, hides the count and keeps the day headers", () => {
    expect(page).toContain('{t("sumNet")}');
    expect(page).toContain("signedShekels(summaryQuery.data.net, locale)");
    expect(table).toContain("max-sm:hidden");
    expect(table).toContain("dayHeading(day.date)");
  });

  it("keeps the filters folded and leaves the area tabs to the header", () => {
    expect(table).toContain('filtersOpen ? "" : "hidden"');
    expect(page).not.toContain("<SectionTabs />");
  });
});
