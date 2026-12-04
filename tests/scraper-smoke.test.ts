import { describe, expect, it } from "vitest";
import { CompanyTypes, createScraper } from "israeli-bank-scrapers";
import {
  CompanyTypes as ForkCompanyTypes,
  createScraper as createForkScraper,
} from "@sergienko4/israeli-bank-scrapers";

// The @puppeteer/browsers override removes extract-zip from the puppeteer 24 tree.
// This smoke test loads the real modules (no network or browser launch) so a broken
// export, ESM/CJS mismatch or missing dependency fails before a user tries to sync.
describe("scraper dependency smoke", () => {
  it("loads the real bank scraper and constructs a scraper", () => {
    expect(typeof createScraper).toBe("function");
    expect(CompanyTypes.hapoalim).toBeTruthy();
    const scraper = createScraper({
      companyId: CompanyTypes.hapoalim,
      startDate: new Date("2026-01-01"),
      combineInstallments: false,
    });
    expect(typeof scraper.scrape).toBe("function");
  });

  it("loads the fork and pension scraper modules", async () => {
    expect(typeof createForkScraper).toBe("function");
    expect(ForkCompanyTypes.Max).toBeTruthy();
    const pension = await import("israeli-pension-scrapers");
    expect(typeof pension.scrapePension).toBe("function");
  });
});
