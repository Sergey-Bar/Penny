// Locale metadata shared by the app, desktop shell and launchers. The locale list itself lives in
// routing.ts (already used by Next.js), so there is one source of truth for the union.
import { locales, type Locale } from "./routing";

export const ALL_APP_LOCALES = locales;
export type AppLocale = Locale;

/** Every supported locale ships a complete dictionary (checked by check:localization). */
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

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === "string" && (ALL_APP_LOCALES as readonly string[]).includes(value);
}

export function isPublishedAppLocale(value: unknown): value is PublishedAppLocale {
  return typeof value === "string" && (PUBLISHED_APP_LOCALES as readonly string[]).includes(value);
}

export function localeMeta(locale: AppLocale): LocaleMeta {
  return LOCALE_META[locale];
}

export function canSelectLocale(locale: unknown): locale is PublishedAppLocale {
  return isPublishedAppLocale(locale);
}

/** The Intl tag for a next-intl locale string, so dates and numbers follow the reader's language. */
export function intlLocale(locale: string): string {
  return isAppLocale(locale) ? LOCALE_META[locale].intlLocale : LOCALE_META.en.intlLocale;
}
