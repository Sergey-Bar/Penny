export const locales = ["en", "he", "ru", "fr"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "he";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

export function dirFor(locale: Locale): "ltr" | "rtl" {
  return locale === "he" ? "rtl" : "ltr";
}

export const LOCALE_COOKIE = "NEXT_LOCALE";
