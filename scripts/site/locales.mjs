// One locale table for the website build and QA gates. Hebrew is at the site root, every other
// locale mirrors the same relative page path under its prefix.
export const SITE_LOCALES = [
  {
    code: "he",
    prefix: "/",
    lang: "he",
    dir: "rtl",
    intlLocale: "he-IL",
    ogLocale: "he_IL",
    name: "עברית",
  },
  {
    code: "en",
    prefix: "/en/",
    lang: "en",
    dir: "ltr",
    intlLocale: "en-US",
    ogLocale: "en_US",
    name: "English",
  },
  {
    code: "ru",
    prefix: "/ru/",
    lang: "ru",
    dir: "ltr",
    intlLocale: "ru-RU",
    ogLocale: "ru_RU",
    name: "Русский",
  },
  {
    code: "fr",
    prefix: "/fr/",
    lang: "fr",
    dir: "ltr",
    intlLocale: "fr-FR",
    ogLocale: "fr_FR",
    name: "Français",
  },
];

export const SITE_LOCALE_CODES = SITE_LOCALES.map((locale) => locale.code);

// French is not published until every page, calculator, trust/legal page, learn article, app string,
// server-generated text and review file are complete and reviewed. No partial French ships.
export const PUBLISHED_SITE_LOCALES = SITE_LOCALES.filter((locale) => locale.code !== "fr");

export function siteLocale(code) {
  const locale = SITE_LOCALES.find((entry) => entry.code === code);
  if (!locale) throw new Error(`unsupported site locale: ${String(code)}`);
  return locale;
}

/** Path of a relative page (for example "guide-budget.html") in one locale. */
export function localePath(code, page = "") {
  const locale = siteLocale(code);
  const clean = String(page).replace(/^\/+/, "");
  return `${locale.prefix}${clean}`;
}

/** Canonical href + hreflang alternates for one page across every locale, with x-default = Hebrew. */
export function localeAlternates(page, origin = "https://sergey-bar.github.io/Penny") {
  const base = origin.replace(/\/+$/, "");
  return {
    canonical: `${base}${localePath("he", page)}`,
    alternates: SITE_LOCALES.map((locale) => ({
      hreflang: locale.lang,
      href: `${base}${localePath(locale.code, page)}`,
    })).concat({ hreflang: "x-default", href: `${base}${localePath("he", page)}` }),
  };
}

export function isRtlSiteLocale(code) {
  return siteLocale(code).dir === "rtl";
}
