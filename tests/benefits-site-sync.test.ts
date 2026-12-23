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
  it("keeps the partner names and the referral code untranslated on the French page", () => {
    const fr = readFileSync(path.join(process.cwd(), "website", "fr", "benefits.html"), "utf8");
    for (const name of [
      "ONE ZERO",
      "Psagot Trade",
      "IBI Trade",
      "Meitav Trade",
      "RiseUp",
      "COVER",
      "Wise",
    ])
      expect(fr, name).toContain(`<span>${name}</span>`);
    expect(fr).toContain('class="ox-code">SBRARZA3<');
  });

  it("reads the shared catalog and does not sort by compensation", () => {
    expect(builder).toContain("data', 'benefits.json");
    expect(builder).toContain("apply_catalog");
    expect(builder).not.toMatch(/compensation.*sort|sort.*compensation/i);
  });

  it("publishes every active partner link in every language", () => {
    for (const offer of catalog)
      for (const [lang, html] of Object.entries(pages)) {
        expect(html, `${lang} ${offer.id}`).toContain(offer.ctaUrl);
        // The Russian translator once spelled the referral code in Cyrillic.
        const code = offer.eligibility.requiresCode;
        if (code) expect(html, `${lang} ${offer.id} code`).toContain(`class="ox-code">${code}<`);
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
          expect(
            normalise(html).replace(/(\d)\s(?=\d{3})/g, "$1"),
            `${lang} ${offer.id} value`,
          ).toContain(normalise(text.valueLabel).replace(/[^\d]/g, ""));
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

  it("lists COVER with the other offers and renders its card in the pension tab in he, en and ru", () => {
    const cover = catalog.find((offer) => offer.id === "cover-referral");
    if (!cover) throw new Error("cover-referral missing");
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
      expect(html, `${lang} checked`).toContain(cover!.lastVerified);
      expect(html, `${lang} no separate section`).not.toContain("ox-featured");
      const tiles = html.slice(html.indexOf('class="ox-tiles"'), html.indexOf('class="ox-band"'));
      expect(tiles.match(/data-tab-target=/g), `${lang} tiles`).toHaveLength(catalog.length);
      expect(tiles, `${lang} tile opens the pension tab`).toMatch(
        /data-tab-target="ot-3"[\s\S]*?assets\/logos\/cover\.co\.il\.png[\s\S]*?COVER/,
      );
      expect(tiles, `${lang} Wise tile opens the transfers tab`).toMatch(
        /data-tab-target="ot-4"[\s\S]*?Wise/,
      );
      expect(html, `${lang} transfers tab`).toContain('data-tab-hash="transfers"');
      expect(html, `${lang} pension tab`).toContain('data-tab-hash="pension"');
      const panel = html.slice(html.indexOf('id="op-3"'), html.indexOf('class="ox-sources"'));
      expect(panel, `${lang} card in the pension tab`).toContain(`href="${cover!.ctaUrl}"`);
      expect(html, `${lang} our link is not offered for copying`).not.toContain(
        `data-copy="${cover!.ctaUrl}"`,
      );
      expect(panel, `${lang} sponsored`).toContain('rel="sponsored noopener" target="_blank"');
    }
  });
});
