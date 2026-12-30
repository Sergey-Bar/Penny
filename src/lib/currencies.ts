/**
 * Every ISO 4217 currency, plus crypto and metals, with the correct minor-unit count, names,
 * symbols, a selectable base and a conversion that never turns a missing rate into zero.
 *
 * Rates are ILS per unit of the currency, keyed by ISO code. A manual override wins over the
 * market rate for its date. The base switch changes presentation, not the underlying amounts.
 */

type CurrencyKind = "fiat" | "crypto" | "metal" | "custom";

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  kind: CurrencyKind;
}

/** Currencies with no minor unit, or with three, so a formatter uses the right precision. */
const ZERO_DECIMALS = new Set([
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "ISK",
  "JPY",
  "KMF",
  "KRW",
  "PYG",
  "RWF",
  "UGX",
  "UYI",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
]);
const THREE_DECIMALS = new Set(["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"]);

const CRYPTO: CurrencyInfo[] = [
  { code: "BTC", name: "Bitcoin", symbol: "₿", decimals: 8, kind: "crypto" },
  { code: "ETH", name: "Ether", symbol: "Ξ", decimals: 8, kind: "crypto" },
  { code: "USDT", name: "Tether", symbol: "₮", decimals: 6, kind: "crypto" },
  { code: "USDC", name: "USD Coin", symbol: "$", decimals: 6, kind: "crypto" },
  { code: "SOL", name: "Solana", symbol: "◎", decimals: 8, kind: "crypto" },
  { code: "XRP", name: "XRP", symbol: "XRP", decimals: 6, kind: "crypto" },
];

const METALS: CurrencyInfo[] = [
  { code: "XAU", name: "Gold (gram)", symbol: "g", decimals: 4, kind: "metal" },
  { code: "XAG", name: "Silver (gram)", symbol: "g", decimals: 4, kind: "metal" },
  { code: "XPT", name: "Platinum (gram)", symbol: "g", decimals: 4, kind: "metal" },
];

function isoCodes(): string[] {
  try {
    const supported = (
      Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf?.("currency");
    if (supported?.length) return supported;
  } catch {
    // Older runtimes fall back to the common list below.
  }
  return [
    "ILS",
    "USD",
    "EUR",
    "GBP",
    "JPY",
    "CHF",
    "CAD",
    "AUD",
    "CNY",
    "HKD",
    "SGD",
    "NZD",
    "SEK",
    "NOK",
    "DKK",
    "PLN",
    "CZK",
    "HUF",
    "RON",
    "BGN",
    "TRY",
    "RUB",
    "UAH",
    "ZAR",
    "BRL",
    "MXN",
    "ARS",
    "CLP",
    "COP",
    "INR",
    "THB",
    "KRW",
    "TWD",
    "AED",
    "SAR",
    "QAR",
    "KWD",
    "BHD",
    "OMR",
    "JOD",
    "EGP",
    "KZT",
    "GEL",
    "AMD",
    "AZN",
    "KGS",
    "UZS",
    "JPY",
  ];
}

function safeName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Common symbols; everything else is shown by its ISO code, exactly as a bank statement does. */
const SYMBOLS: Record<string, string> = {
  ILS: "₪",
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  CNY: "¥",
  KRW: "₩",
  INR: "₹",
  RUB: "₽",
  TRY: "₺",
  BRL: "R$",
  CAD: "C$",
  AUD: "A$",
  NZD: "NZ$",
  CHF: "CHF",
  THB: "฿",
  VND: "₫",
  PHP: "₱",
  UAH: "₴",
  NGN: "₦",
  ZAR: "R",
  MXN: "MX$",
  SGD: "S$",
  HKD: "HK$",
};

function safeSymbol(code: string): string {
  return SYMBOLS[code] ?? code;
}

/** The full selectable list, alphabetical by code, with fiat first. */
export function allCurrencies(): CurrencyInfo[] {
  const fiat: CurrencyInfo[] = [...new Set(isoCodes())]
    .filter((code) => !["BTC", "ETH", "XAU", "XAG", "XPT"].includes(code))
    .sort()
    .map((code) => ({
      code,
      name: safeName(code),
      symbol: safeSymbol(code),
      decimals: ZERO_DECIMALS.has(code) ? 0 : THREE_DECIMALS.has(code) ? 3 : 2,
      kind: "fiat" as const,
    }));
  return [...fiat, ...CRYPTO, ...METALS];
}

const DEFAULT_LIST = allCurrencies();

/** Fiat currencies whose ISO code is not simply the two-letter country code. */
const CURRENCY_COUNTRY: Record<string, string> = {
  EUR: "EU",
  XAF: "CM",
  XOF: "SN",
  XCD: "AG",
  XPF: "PF",
  XDR: "",
  CNH: "CN",
  GGP: "GG",
  JEP: "JE",
  IMP: "IM",
  KID: "KI",
  TVD: "TV",
  FKP: "FK",
  SHP: "SH",
  ZWG: "ZW",
};

/** Flag emoji for a fiat currency (empty for crypto/metals and supranational units). */
export function currencyFlag(code: string): string {
  const upper = code.trim().toUpperCase();
  const info = DEFAULT_LIST.find((currency) => currency.code === upper);
  if (info && info.kind !== "fiat") return "";
  const country = CURRENCY_COUNTRY[upper] ?? (upper.length === 3 ? upper.slice(0, 2) : "");
  if (!/^[A-Z]{2}$/.test(country)) return "";
  return String.fromCodePoint(...[...country].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65));
}

/** The display symbol for a currency code, falling back to the ISO code. */
export function currencySymbol(code: string): string {
  return (
    DEFAULT_LIST.find((currency) => currency.code === code.trim().toUpperCase())?.symbol ?? code
  );
}

/** Minor-unit count for a code. */
export function currencyDecimals(code: string): number {
  const upper = code.toUpperCase();
  if (ZERO_DECIMALS.has(upper)) return 0;
  if (THREE_DECIMALS.has(upper)) return 3;
  const found = DEFAULT_LIST.find((currency) => currency.code === upper);
  return found ? found.decimals : 2;
}

/** A known ISO, crypto or metal code; a custom code is allowed only when it is declared. */
export function currencyInfo(
  code: string,
  custom: { code: string; name: string; symbol: string; decimals: number }[] = [],
): CurrencyInfo | null {
  const upper = code.trim().toUpperCase();
  if (!upper) return null;
  const found = DEFAULT_LIST.find((currency) => currency.code === upper);
  if (found) return found;
  const defined = custom.find((entry) => entry.code.toUpperCase() === upper);
  return defined ? { ...defined, kind: "custom" } : null;
}

export function isKnownCurrency(code: string, custom: unknown[] = []): boolean {
  return (
    currencyInfo(
      code,
      custom as { code: string; name: string; symbol: string; decimals: number }[],
    ) != null
  );
}

/** ILS per unit. A manual override for the same date wins over the market rate. */
export function rateOf(
  code: string,
  rates: Record<string, number>,
  overrides: { currency: string; date: string; rate: number }[] = [],
  date?: string,
): number | null {
  const upper = code.trim().toUpperCase();
  if (upper === "ILS") return 1;
  const override = date
    ? overrides.find((row) => row.currency.toUpperCase() === upper && row.date === date)
    : overrides.find((row) => row.currency.toUpperCase() === upper);
  if (override && Number.isFinite(override.rate) && override.rate > 0) return override.rate;
  const rate = rates[upper];
  return Number.isFinite(rate) && (rate as number) > 0 ? (rate as number) : null;
}

/** Convert an amount, or return null and the native amount so the screen can say "no rate". */
export function convert(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>,
  overrides: { currency: string; date: string; rate: number }[] = [],
  date?: string,
): { amount: number | null; native: number; noRate: boolean } {
  if (!Number.isFinite(amount)) return { amount: null, native: amount, noRate: true };
  if (from.toUpperCase() === to.toUpperCase()) return { amount, native: amount, noRate: false };
  const fromRate = rateOf(from, rates, overrides, date);
  const toRate = rateOf(to, rates, overrides, date);
  if (fromRate == null || toRate == null) return { amount: null, native: amount, noRate: true };
  return { amount: (amount * fromRate) / toRate, native: amount, noRate: false };
}

/** The selectable base currency, defaulting to ILS, and only a known code. */
export function baseCurrency(value: unknown, custom: unknown[] = []): string {
  if (typeof value === "string" && isKnownCurrency(value, custom)) return value.toUpperCase();
  return "ILS";
}

/** The total of several amounts once converted to the base; missing rates are reported, not zeroed. */
export function convertedTotal(
  rows: { amount: number; currency: string }[],
  base: string,
  rates: Record<string, number>,
  overrides: { currency: string; date: string; rate: number }[] = [],
  date?: string,
): { total: number; missing: string[]; converted: number } {
  let total = 0;
  const missing: string[] = [];
  let converted = 0;
  for (const row of rows) {
    const result = convert(row.amount, row.currency, base, rates, overrides, date);
    if (result.amount == null) missing.push(row.currency.toUpperCase());
    else {
      total += result.amount;
      converted++;
    }
  }
  return {
    total: Math.round(total * 100) / 100,
    missing: [...new Set(missing)],
    converted,
  };
}

/** A custom currency (loyalty points, company scrip) with a manual rate; validated. */
export function parseCustomCurrency(raw: unknown): CurrencyInfo | string {
  const body = (raw ?? {}) as Record<string, unknown>;
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9]{2,8}$/.test(code)) return "code must be 2-8 letters or digits";
  if (DEFAULT_LIST.some((currency) => currency.code === code)) return "code is already a currency";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  if (!name) return "name is required";
  const decimals =
    body.decimals == null || body.decimals === ""
      ? 2
      : typeof body.decimals === "number"
        ? body.decimals
        : typeof body.decimals === "string" && body.decimals.trim() !== ""
          ? Number(body.decimals)
          : Number.NaN;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 8) return "decimals must be 0-8";
  const symbol =
    typeof body.symbol === "string" && body.symbol.trim() ? body.symbol.trim().slice(0, 5) : code;
  return { code, name, symbol, decimals, kind: "custom" };
}
