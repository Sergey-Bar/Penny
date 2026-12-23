import { describe, expect, it } from "vitest";
import { compute } from "../website/assets/calc-core.js";
import { ALL_APP_LOCALES, isPublishedAppLocale, localeMeta } from "../src/i18n/locales";
import {
  SITE_LOCALES,
  localeAlternates,
  localePath,
  siteLocale,
} from "../scripts/site/locales.mjs";

describe("calc-core locale labels", () => {
  it("uses French and Russian labels instead of Hebrew for non-Hebrew locales", () => {
    const input = { horizon: 1, risk: 0, balance: 0 };
    const fr = compute("track", input, "fr") as { rows: { first: string; second: string } };
    expect(fr.rows.first).toBe("Obligations");
    expect(fr.rows.second).toBe("Général");
    expect(JSON.stringify(fr)).not.toMatch(/[\u0590-\u05FF]/);
    const ru = compute("track", input, "ru") as { rows: { first: string } };
    expect(ru.rows.first).toBe("Облигации");
    expect(JSON.stringify(ru)).not.toMatch(/[\u0590-\u05FF]/);
    const en = compute("track", input, "en") as { rows: { first: string } };
    expect(en.rows.first).toBe("Bonds");
  });

  it("never returns Hebrew action copy for French rights or insurance results", () => {
    const rights = compute("rights", { income: 5000, children: 2, reserve: 3, rent: 4000 }, "fr");
    expect(JSON.stringify(rights)).not.toMatch(/[\u0590-\u05FF]/);
    const insurance = compute("insurance", { duplicates: 1, premium: 200 }, "fr");
    expect(JSON.stringify(insurance)).not.toMatch(/[\u0590-\u05FF]/);
  });
});

describe("central locale table", () => {
  it("defines he, en, ru and planned fr for both site and app", () => {
    expect(SITE_LOCALES.map((locale) => locale.code)).toEqual(["he", "en", "ru", "fr"]);
    expect(ALL_APP_LOCALES).toEqual(["en", "he", "ru", "fr"]);
    expect(localeMeta("fr")).toMatchObject({ htmlLang: "fr", dir: "ltr", intlLocale: "fr-FR" });
    expect(isPublishedAppLocale("fr")).toBe(true);
    expect(isPublishedAppLocale("en")).toBe(true);
    expect(siteLocale("fr")).toMatchObject({ prefix: "/fr/", ogLocale: "fr_FR", dir: "ltr" });
    expect(localePath("he", "guide-budget.html")).toBe("/guide-budget.html");
    expect(localePath("fr", "calculators/loan.html")).toBe("/fr/calculators/loan.html");
    const alternates = localeAlternates("index.html");
    expect(alternates.alternates.map((entry) => entry.hreflang)).toEqual([
      "he",
      "en",
      "ru",
      "fr",
      "x-default",
    ]);
    expect(alternates.alternates.find((entry) => entry.hreflang === "fr")?.href).toBe(
      "https://sergey-bar.github.io/Penny/fr/index.html",
    );
  });
});
