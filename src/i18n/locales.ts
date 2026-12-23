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
