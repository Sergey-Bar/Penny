import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseBenefitCatalog } from "@/lib/benefits";

const catalog = parseBenefitCatalog(
  JSON.parse(readFileSync(path.join(process.cwd(), "data", "benefits.json"), "utf8")) as unknown,
);
const hePage = readFileSync(path.join(process.cwd(), "website", "benefits.html"), "utf8");
const enPage = readFileSync(path.join(process.cwd(), "website", "en", "benefits.html"), "utf8");
const builder = readFileSync(
  path.join(process.cwd(), "scripts", "site", "build-offers.py"),
  "utf8",
);

describe("website catalog sync", () => {
  it("reads the shared catalog and does not sort by compensation", () => {
    expect(builder).toContain("data', 'benefits.json");
    expect(builder).toContain("apply_catalog");
    expect(builder).not.toMatch(/compensation.*sort|sort.*compensation/i);
  });

  it("publishes every active partner link in both languages", () => {
    for (const offer of catalog) {
      expect(hePage, offer.id).toContain(offer.ctaUrl);
      expect(enPage, offer.id).toContain(offer.ctaUrl);
    }
  });

  it("publishes the catalog values and checked date", () => {
    // The Hebrew site deliberately renders the shekel sign before the number for RTL reading.
    const normalise = (text: string) => text.replace(/₪/g, "").replace(/\s+/g, " ");
    for (const offer of catalog) {
      expect(normalise(hePage), offer.id).toContain(normalise(offer.translations.he.valueLabel));
      expect(normalise(enPage), offer.id).toContain(normalise(offer.translations.en.valueLabel));
      expect(hePage, offer.id).toContain(offer.lastVerified);
      expect(enPage, offer.id).toContain(offer.lastVerified);
    }
    const checked = catalog
      .map((offer) => offer.lastVerified)
      .sort()
      .at(-1);
    expect(hePage).toContain(checked);
    expect(enPage).toContain(checked);
  });
});
