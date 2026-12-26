import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  activeBenefitOffers,
  isActive,
  isExpired,
  isStale,
  parseBenefitCatalog,
  type BenefitOffer,
} from "@/lib/benefits";

const raw = JSON.parse(
  readFileSync(path.join(process.cwd(), "data", "benefits.json"), "utf8"),
) as unknown;
const catalog = parseBenefitCatalog(raw);
const TODAY = "2026-12-22";

function cloneRaw(): { offers: Record<string, unknown>[] } {
  return JSON.parse(JSON.stringify(raw)) as { offers: Record<string, unknown>[] };
}

describe("shared benefits catalog", () => {
  it("has seven approved offers with unique ids and complete translations", () => {
    expect(catalog).toHaveLength(7);
    expect(new Set(catalog.map((offer) => offer.id)).size).toBe(catalog.length);
    for (const offer of catalog) {
      for (const locale of ["he", "en", "ru"] as const) {
        expect(offer.translations[locale].title.length).toBeGreaterThan(0);
        expect(offer.translations[locale].summary.length).toBeGreaterThan(0);
        expect(offer.translations[locale].valueLabel.length).toBeGreaterThan(0);
        expect(offer.translations[locale].steps.length).toBeGreaterThan(0);
        expect(offer.translations[locale].terms.length).toBeGreaterThan(0);
        expect(offer.disclosure[locale]).toMatch(/recommendation|המלצה|рекомендация/i);
      }
    }
  });

  it("uses HTTPS links, valid dates and finite values", () => {
    for (const offer of catalog) {
      for (const url of [offer.ctaUrl, offer.termsUrl, offer.sourceUrl]) {
        expect(url.startsWith("https://"), `${offer.id}: ${url}`).toBe(true);
      }
      expect(offer.validFrom <= offer.lastVerified).toBe(true);
      if (offer.validUntil) expect(offer.lastVerified <= offer.validUntil).toBe(true);
      expect(Number.isFinite(offer.match.maxSaving)).toBe(true);
      expect(Number.isFinite(offer.match.estimatedValue)).toBe(true);
      expect(Number.isFinite(offer.sortValue)).toBe(true);
      expect(Array.isArray(offer.match.opportunityTypes)).toBe(true);
    }
  });

  it("has no expired active offer and hides expired offers", () => {
    const active = activeBenefitOffers(catalog, TODAY);
    expect(active.length).toBeGreaterThan(0);
    expect(active.some((offer) => offer.validUntil && offer.validUntil < TODAY)).toBe(false);
    const expired: BenefitOffer = { ...catalog[0], validUntil: "2026-01-01" };
    expect(isExpired(expired, TODAY)).toBe(true);
    expect(activeBenefitOffers([expired], TODAY)).toEqual([]);

    const future: BenefitOffer = {
      ...catalog[0],
      validFrom: "2027-01-01",
      lastVerified: "2027-01-01",
    };
    expect(isActive(future, TODAY)).toBe(false);
    expect(activeBenefitOffers([future], TODAY)).toEqual([]);
  });

  it("marks offers not verified for 90 days as stale", () => {
    expect(isStale(catalog[0], "2026-12-24")).toBe(false);
    expect(isStale(catalog[0], "2027-06-01")).toBe(true);
  });

  it("orders the general catalog by category, then sortValue", () => {
    const active = activeBenefitOffers(catalog, TODAY);
    const categories = active.map((offer) => offer.category);
    const expected = ["bank", "trading", "trading", "trading", "everyday", "everyday", "cashflow"];
    expect(categories).toEqual(expected);
    const trading = active.filter((offer) => offer.category === "trading");
    expect(trading.map((offer) => offer.sortValue)).toEqual([20, 30, 40]);
  });

  it("carries the COVER referral as a featured everyday offer without matching it", () => {
    const cover = catalog.find((offer) => offer.id === "cover-referral");
    expect(cover).toMatchObject({
      category: "everyday",
      partner: "Cover",
      featured: true,
      affiliate: true,
      validUntil: null,
      lastVerified: "2026-12-22",
      sortValue: 10,
    });
    expect(cover?.ctaUrl).toBe("https://my.coverai.co.il/he/home/?fnd=H0cKeC");
    expect(cover?.eligibility).toMatchObject({
      newCustomerOnly: false,
      minDeposit: null,
      minMonthlyTransfer: null,
      minActivityDays: null,
      requiresCode: null,
      earlyClosurePenalty: false,
    });
    expect(cover?.match).toMatchObject({
      opportunityTypes: ["referral"],
      categories: ["everyday"],
      maxSaving: 100,
      estimatedValue: 0,
    });
    // The reader signs up through our link: the free service is their offer, and the ₪100 is only for referring a friend.
    expect(cover?.translations.he.valueLabel).toBe("הרשמה חינם");
    for (const text of Object.values(cover!.translations)) {
      expect(text.summary).not.toMatch(/100/);
      expect(text.terms).toMatch(/10[,  ]000/);
    }
    for (const text of Object.values(cover!.disclosure)) expect(text).toMatch(/100/);
    expect(cover?.translations.he.title).toBe("COVER");
    expect(cover?.translations.en.title).toBe("COVER");
    expect(cover?.translations.ru.title).toBe("COVER");
  });

  it("defaults optional offer flags to false and rejects invalid values", () => {
    const parsed = parseBenefitCatalog(
      JSON.parse(
        JSON.stringify({
          offers: [
            {
              ...(cloneRaw().offers[0] as Record<string, unknown>),
              featured: undefined,
            },
          ],
        }),
      ) as unknown,
    );
    expect(parsed[0].featured).toBe(false);

    const badFeatured = cloneRaw();
    badFeatured.offers[0].featured = "yes";
    expect(() => parseBenefitCatalog(badFeatured)).toThrow(/featured/);
  });

  it("rejects fractional saving caps and sort values", () => {
    const badMax = cloneRaw();
    (badMax.offers[0].match as Record<string, unknown>).maxSaving = 125.5;
    expect(() => parseBenefitCatalog(badMax)).toThrow(/integer/);
    const badSort = cloneRaw();
    badSort.offers[0].sortValue = 1.5;
    expect(() => parseBenefitCatalog(badSort)).toThrow(/integer/);
  });

  it("rejects a duplicated id", () => {
    const broken = cloneRaw();
    broken.offers[1].id = broken.offers[0].id;
    expect(() => parseBenefitCatalog(broken)).toThrow(/duplicated/);
  });

  it("rejects a non-HTTPS link", () => {
    const broken = cloneRaw();
    broken.offers[0].ctaUrl = "http://example.com";
    expect(() => parseBenefitCatalog(broken)).toThrow(/HTTPS/);
  });

  it("rejects an HTTPS URL with no host", () => {
    for (const bad of ["https://", "https:///path", "https://?x=1"]) {
      const broken = cloneRaw();
      broken.offers[0].ctaUrl = bad;
      expect(() => parseBenefitCatalog(broken)).toThrow(/HTTPS/);
    }
  });

  it("rejects an offer without Russian strings", () => {
    const broken = cloneRaw();
    delete (broken.offers[0].translations as Record<string, unknown>).ru;
    expect(() => parseBenefitCatalog(broken)).toThrow(/ru/);
  });

  it("rejects dates outside the offer window", () => {
    const broken = cloneRaw();
    broken.offers[0].validUntil = "2026-11-01";
    expect(() => parseBenefitCatalog(broken)).toThrow(/validUntil/);
  });

  it("rejects an unknown category and opportunity type", () => {
    const badCategory = cloneRaw();
    badCategory.offers[0].category = "crypto";
    expect(() => parseBenefitCatalog(badCategory)).toThrow(/category/);

    const badType = cloneRaw();
    (badType.offers[0].match as Record<string, unknown>).opportunityTypes = ["spaceship"];
    expect(() => parseBenefitCatalog(badType)).toThrow(/opportunityTypes/);
  });

  it("rejects a missing disclosure", () => {
    const broken = cloneRaw();
    delete (broken.offers[0].disclosure as Record<string, unknown>).he;
    expect(() => parseBenefitCatalog(broken)).toThrow(/disclosure/);
  });

  it("rejects a non-boolean eligibility flag and a negative value", () => {
    const badFlag = cloneRaw();
    (badFlag.offers[0].eligibility as Record<string, unknown>).newCustomerOnly = "false";
    expect(() => parseBenefitCatalog(badFlag)).toThrow(/newCustomerOnly/);

    const negative = cloneRaw();
    (negative.offers[0].match as Record<string, unknown>).maxSaving = -1;
    expect(() => parseBenefitCatalog(negative)).toThrow(/maxSaving/);
  });
});
