import { formatMoney } from "./money";

/** The original amount of a foreign-currency charge ("$12.50"), or null for shekels or an unknown currency code. */
export function foreignAmount(
  amount: number,
  currency: string | null | undefined,
  locale: string,
): string | null {
  if (!currency || !/^[A-Z]{3}$/.test(currency) || currency === "ILS" || !Number.isFinite(amount))
    return null;
  try {
    // `en` means the app's English UI; a foreign charge uses the same symbol placement as en-US.
    const moneyLocale = locale === "en" ? "en-US" : locale;
    return formatMoney(amount, { locale: moneyLocale, currency, digits: 2 }).replace(
      /[\u2066\u2069]/g,
      "",
    );
  } catch {
    return null;
  }
}
