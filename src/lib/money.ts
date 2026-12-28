import { currencyDecimals } from "./currencies";

export function fmt(n: number, locale: string, digits = 0): string {
  const tag =
    locale === "he"
      ? "he-IL"
      : locale === "ru"
        ? "ru-RU"
        : locale === "fr" || locale === "fr-FR"
          ? "fr-FR"
          : "en-US";
  return n.toLocaleString(tag, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

const SHEKEL = "\u20AA";
const LTR_ISOLATE = "\u2066";
const POP_DIRECTIONAL_ISOLATE = "\u2069";
const MINUS = "\u2212";
const BULLETS = "\u2022\u2022\u2022";

function bcp47(locale: string): string {
  if (locale === "he" || locale === "he-IL") return "he-IL";
  if (locale === "en" || locale === "en-IL") return "en-IL";
  if (locale === "ru" || locale === "ru-RU") return "ru-RU";
  if (locale === "fr" || locale === "fr-FR") return "fr-FR";
  return locale || "en-IL";
}

function numberLocale(locale: string): string {
  if (locale === "he" || locale === "he-IL") return "he";
  if (locale === "ru" || locale === "ru-RU") return "ru";
  if (locale === "fr" || locale === "fr-FR") return "fr";
  return "en";
}

function currencySymbol(currency: string, locale: string): string {
  if (currency === "ILS") return SHEKEL;
  try {
    const parts = new Intl.NumberFormat(bcp47(locale), {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(0);
    return parts.find((part) => part.type === "currency")!.value;
  } catch {
    return currency;
  }
}

export interface MoneyFormatOptions {
  /** UI locale; amounts keep a stable shape in every locale. */
  locale?: string;
  /** ISO 4217 code. Default ILS. */
  currency?: string;
  /** Fixed fraction digits. Default 0 for ILS and 2 for other currencies. */
  digits?: number;
  /** "auto" shows only a minus; "always" also shows a plus on income. */
  sign?: "auto" | "always";
  /** Hides the number but keeps the sign and currency (screenshots, shared screens). */
  privacy?: boolean;
  /** 48.7K / 2.7M instead of the full amount. */
  compact?: boolean;
  /** Foreign currency label style; defaults to the locale's symbol. */
  currencyDisplay?: "symbol" | "code";
}

/**
 * The one money formatter. ILS keeps the LTR isolate that stops the sign jumping inside Hebrew
 * text; other currencies use Intl's currency symbol and grouping. Privacy, sign, compact and
 * fraction digits are options, not ad-hoc string concatenation at the call site.
 */
const roundsToZero = (value: number, digits: number): boolean => {
  if (!Number.isFinite(value)) return false;
  const factor = 10 ** digits;
  return Number.isFinite(factor) && Math.round(value * factor) === 0;
};

export function formatMoney(n: number, options: MoneyFormatOptions = {}): string {
  const currency = (options.currency ?? "ILS").toUpperCase();
  const locale = bcp47(options.locale ?? "he");
  const digits = options.digits ?? (currency === "ILS" ? 0 : currencyDecimals(currency));
  const sign =
    n < 0 && !roundsToZero(Math.abs(n), options.compact ? 1 : digits)
      ? MINUS
      : options.sign === "always" && n > 0
        ? "+"
        : "";
  const abs = Math.abs(n);

  if (options.privacy) {
    return `${LTR_ISOLATE}${sign}${currencySymbol(currency, locale)}${BULLETS}${POP_DIRECTIONAL_ISOLATE}`;
  }

  if (options.compact) {
    const compact = new Intl.NumberFormat(locale, {
      notation: "compact",
      maximumFractionDigits: 1,
    })
      .format(abs)
      .replace(/[\u200e\u200f]/g, "");
    return `${LTR_ISOLATE}${sign}${currencySymbol(currency, locale)}${compact}${POP_DIRECTIONAL_ISOLATE}`;
  }

  if (currency === "ILS") {
    return `${LTR_ISOLATE}${sign}${SHEKEL}${fmt(abs, numberLocale(locale), digits)}${POP_DIRECTIONAL_ISOLATE}`;
  }

  try {
    const formatted = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: options.currencyDisplay ?? "symbol",
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(abs);
    return `${LTR_ISOLATE}${sign}${formatted.replace(/[\u200e\u200f]/g, "")}${POP_DIRECTIONAL_ISOLATE}`;
  } catch {
    return `${LTR_ISOLATE}${sign}${currency}${fmt(abs, numberLocale(locale), digits)}${POP_DIRECTIONAL_ISOLATE}`;
  }
}

/** Short form for tiles: 48.7K, 2.7M, with the same sign/currency/privacy rules. */
export function formatMoneyCompact(
  n: number,
  options: Omit<MoneyFormatOptions, "compact"> = {},
): string {
  return formatMoney(n, { ...options, compact: true });
}

/** Plain count/number formatting for anything that is not money. */
export function formatNumber(n: number, locale: string, digits = 0): string {
  return fmt(n, locale, digits);
}

/** A percent value already in percent units (12.3 -> "12.3%"), not a 0..1 ratio. */
export function formatPercent(
  percent: number,
  locale: string,
  digits = 1,
  sign: "auto" | "always" = "auto",
): string {
  const prefix =
    percent < 0 && !roundsToZero(Math.abs(percent), digits)
      ? MINUS
      : sign === "always" && percent > 0
        ? "+"
        : "";
  return `${LTR_ISOLATE}${prefix}${fmt(Math.abs(percent), locale, digits)}%${POP_DIRECTIONAL_ISOLATE}`;
}

const localeTag = (locale: string) =>
  locale === "he" || locale === "he-IL"
    ? "he-IL"
    : locale === "ru" || locale === "ru-RU"
      ? "ru-RU"
      : locale === "fr" || locale === "fr-FR"
        ? "fr-FR"
        : "en-US";

/** Compact plain numbers for chart axes and counts (1.5K, 2.4M). */
export function formatCompactNumber(n: number, locale: string, digits = 1): string {
  return new Intl.NumberFormat(localeTag(locale), {
    notation: "compact",
    maximumFractionDigits: digits,
  })
    .format(n)
    .replace(/[\u200e\u200f]/g, "");
}

/** Narrow unit formatting for durations such as "3 min". */
export function formatUnit(n: number, unit: string, locale: string): string {
  return new Intl.NumberFormat(localeTag(locale), {
    style: "unit",
    unit,
    unitDisplay: "narrow",
  }).format(n);
}

/** Absolute amount for labels that draw their own sign; two decimals by default. */
export function formatCurrency(
  amount: number,
  currency = "ILS",
  locale = "en-US",
  digits = 2,
): string {
  const russian = locale === "ru" || locale === "ru-RU";
  const french = locale === "fr" || locale === "fr-FR";
  if (currency === "ILS")
    return `${SHEKEL}${fmt(Math.abs(amount), russian ? "ru" : french ? "fr" : "en", digits)}`;
  try {
    return new Intl.NumberFormat(russian ? "ru-RU" : french ? "fr-FR" : "en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: Math.max(2, digits),
    }).format(Math.abs(amount));
  } catch {
    return `${Math.abs(amount).toFixed(digits)} ${currency}`;
  }
}

/** The original amount of a foreign-currency charge ("$12.50"), or null for shekels or an unknown currency code. */
export function foreignAmount(
  amount: number,
  currency: string | null | undefined,
  _locale?: string,
): string | null {
  if (!currency || !/^[A-Z]{3}$/.test(currency) || currency === "ILS" || !Number.isFinite(amount))
    return null;
  // The regex above guarantees a well-formed three-letter code, so Intl cannot throw here.
  return formatMoney(amount, { locale: "en-US", currency, digits: 2 }).replace(
    /[\u2066\u2069]/g,
    "",
  );
}

/** ₪ amount; the LTR isolate keeps the sign in front inside Hebrew text. */
/**
 * The selected base currency. Amounts in the ledger and in every report are normalized to ILS;
 * `shekels()` converts them for display with the current ILS-per-base rate. A base with no rate
 * falls back to ILS instead of showing a wrong number.
 */
export interface DisplayBase {
  code: string;
  /** ILS per one unit of the base. 1 for ILS. */
  rate: number;
  asOf?: string | null;
}

let displayBase: DisplayBase = { code: "ILS", rate: 1, asOf: null };

export function setDisplayBase(base: DisplayBase): void {
  displayBase =
    base.code !== "ILS" && Number.isFinite(base.rate) && base.rate > 0
      ? { ...base }
      : { code: "ILS", rate: 1, asOf: base.asOf ?? null };
}

export function getDisplayBase(): DisplayBase {
  return displayBase;
}

export function resetDisplayBase(): void {
  displayBase = { code: "ILS", rate: 1, asOf: null };
}

/** ILS amount formatted in the selected base, or in ILS when the base has no rate. */
export function shekels(n: number, locale: string, sign: "auto" | "always" = "auto"): string {
  if (displayBase.code !== "ILS" && displayBase.rate > 0) {
    return formatMoney(n / displayBase.rate, {
      locale,
      sign,
      currency: displayBase.code,
      digits: currencyDecimals(displayBase.code),
    });
  }
  return formatMoney(n, { locale, sign });
}

/**
 * Rounds a money value to agorot without float drift: Math.round(1.005 * 100) is 100, not 101,
 * because 1.005 is really 1.00499999… — so half-up rounding silently loses a cent.
 */
export const roundCents = (n: number): number => {
  if (!Number.isFinite(n)) return 0;
  const cents = Math.round(Number((Math.abs(n) * 100).toPrecision(12)));
  if (cents === 0) return 0;
  return (n < 0 ? -1 : 1) * (cents / 100);
};

/**
 * roundCents on the named fields of a row or rows, in place. Amounts are stored as REAL shekels, so a
 * SQL SUM carries float drift (0.1 + 0.2 = 0.30000000000000004) unless it is rounded where it is read.
 */
export function roundSums<T extends object>(rows: T[], ...keys: (keyof T)[]): T[];
export function roundSums<T extends object>(row: T, ...keys: (keyof T)[]): T;
export function roundSums<T extends object>(input: T | T[], ...keys: (keyof T)[]): T | T[] {
  for (const row of Array.isArray(input) ? input : [input]) {
    if (!row) continue;
    for (const k of keys) {
      const v = row[k];
      if (typeof v === "number") row[k] = roundCents(v) as T[keyof T];
    }
  }
  return input;
}

/** Short ₪ amount (48.7K, 2.7M), kept for callers that have not moved to formatMoneyCompact. */
export function compactShekels(n: number, locale: string): string {
  return formatMoneyCompact(n, { locale });
}

/** Like shekels, with "+" on positive amounts too (income, money left). */
export function signedShekels(n: number, locale: string, digits = 0): string {
  return formatMoney(n, { locale, digits, sign: "always" });
}
