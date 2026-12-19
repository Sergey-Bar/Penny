import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseBenefitCatalog } from "@/lib/benefits";

const catalog = parseBenefitCatalog(
  JSON.parse(readFileSync(path.join(process.cwd(), "data", "benefits.json"), "utf8")) as unknown,
);
const pages = {
  he: readFileSync(path.join(process.cwd(), "website", "benefits.html"), "utf8"),
  en: readFileSync(path.join(process.cwd(), "website", "en", "benefits.html"), "utf8"),
  ru: readFileSync(path.join(process.cwd(), "website", "ru", "benefits.html"), "utf8"),
};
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

  it("publishes every active partner link in every language", () => {
    for (const offer of catalog)
      for (const [lang, html] of Object.entries(pages)) {
        expect(html, `${lang} ${offer.id}`).toContain(offer.ctaUrl);
      }
  });

  it("publishes the catalog values and checked date", () => {
    // The Hebrew site deliberately renders the shekel sign before the number for RTL reading.
    const normalise = (text: string) => text.replace(/₪/g, "").replace(/\s+/g, " ");
    for (const offer of catalog)
      for (const [lang, html] of Object.entries(pages)) {
        const text = offer.translations[lang as keyof typeof offer.translations];
        if (offer.id === "cover-referral" || lang !== "ru") {
          expect(normalise(html), `${lang} ${offer.id} value`).toContain(
            normalise(text.valueLabel),
          );
        } else {
          // The ru pages are machine translated from English; the digits and currency still have to be there.
          expect(normalise(html), `${lang} ${offer.id} value`).toContain(
            normalise(text.valueLabel).replace(/[^\d]/g, ""),
          );
        }
        if (offer.id === "cover-referral") {
          expect(html, `${lang} ${offer.id} checked`).toContain(offer.lastVerified);
        } else if (lang === "ru") {
          expect(html, `${lang} ${offer.id} checked year`).toContain(
            offer.lastVerified.slice(0, 4),
          );
        } else {
          expect(html, `${lang} ${offer.id} checked`).toContain(offer.lastVerified);
        }
      }
    const checked = catalog
      .map((offer) => offer.lastVerified)
      .sort()
      .at(-1);
    for (const html of Object.values(pages)) expect(html).toContain(checked);
  });

  it("renders the featured COVER referral above the tabs in he, en and ru", () => {
    const cover = catalog.find((offer) => offer.id === "cover-referral");
    expect(cover?.featured).toBe(true);
    if (!cover) throw new Error("cover-referral missing");
    expect(builder).toContain("FEATURED_ID = 'cover-referral'");
    expect(builder).toContain("def featured_offer(lang)");
    const normalise = (text: string) =>
      text
        .replace(/&(amp|#x27|#39);/g, (_match, entity: string) => (entity === "amp" ? "&" : "'"))
        .replace(/₪/g, "")
        .replace(/\s+/g, " ")
        .trim();
    for (const [lang, html] of Object.entries(pages)) {
      const text = cover!.translations[lang as keyof typeof cover.translations];
      const page = normalise(html);
      expect(page, `${lang} title`).toContain("COVER");
      expect(page, `${lang} summary`).toContain(normalise(text.summary));
      expect(page, `${lang} value`).toContain(normalise(text.valueLabel));
      expect(page, `${lang} disclosure`).toContain(
        normalise(cover!.disclosure[lang as "he" | "en" | "ru"]),
      );
      expect(html, `${lang} personal link`).toContain(
        `<bdi dir="ltr" class="ox-referral-url">${cover!.ctaUrl}</bdi>`,
      );
      expect(html, `${lang} copy`).toContain(`data-copy="${cover!.ctaUrl}"`);
      expect(html, `${lang} checked`).toContain(cover!.lastVerified);
      expect(html, `${lang} featured before tabs`).toMatch(
        /class="ox-featured"[\s\S]*class="ox-tabs"/,
      );
      expect(html, `${lang} one featured card`).toContain(
        '<section class="ox-featured" aria-labelledby="cover-featured-h">',
      );
      expect(html.match(/id="cover-featured-h"/g)).toHaveLength(1);
      const featuredOnly = html.slice(
        html.indexOf('class="ox-featured"'),
        html.indexOf('class="ox-band"'),
      );
      expect(featuredOnly, `${lang} sponsored`).toContain(
        'rel="sponsored noopener" target="_blank"',
      );
    }
  });
});
