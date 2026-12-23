import { locales, type Locale } from "./routing";

const INTL_TAG: Record<Locale, string> = {
  he: "he-IL",
  en: "en-US",
  ru: "ru-RU",
  fr: "fr-FR",
};

export function isAppLocale(value: unknown): value is Locale {
  return (locales as readonly unknown[]).includes(value);
}

/** The Intl tag for a next-intl locale string, so dates and numbers follow the reader's language. */
export function intlLocale(locale: string): string {
  return isAppLocale(locale) ? INTL_TAG[locale] : INTL_TAG.en;
}

export const ALL_APP_LOCALES = locales;
export type AppLocale = Locale;
export const PUBLISHED_APP_LOCALES = locales;
export type PublishedAppLocale = Locale;
export interface LocaleMeta {
  code: AppLocale;
  name: string;
  htmlLang: string;
  dir: "rtl" | "ltr";
  intlLocale: string;
  desktopLocale: "he" | "en" | "ru" | "fr";
}
export const LOCALE_META: Record<AppLocale, LocaleMeta> = {
  he: {
    code: "he",
    name: "עברית",
    htmlLang: "he",
    dir: "rtl",
    intlLocale: "he-IL",
    desktopLocale: "he",
  },
  en: {
    code: "en",
    name: "English",
    htmlLang: "en",
    dir: "ltr",
    intlLocale: "en-US",
    desktopLocale: "en",
  },
  ru: {
    code: "ru",
    name: "Русский",
    htmlLang: "ru",
    dir: "ltr",
    intlLocale: "ru-RU",
    desktopLocale: "ru",
  },
  fr: {
    code: "fr",
    name: "Français",
    htmlLang: "fr",
    dir: "ltr",
    intlLocale: "fr-FR",
    desktopLocale: "fr",
  },
};
export function isPublishedAppLocale(value: unknown): value is PublishedAppLocale {
  return isAppLocale(value);
}
export function localeMeta(locale: AppLocale): LocaleMeta {
  return LOCALE_META[locale];
}
