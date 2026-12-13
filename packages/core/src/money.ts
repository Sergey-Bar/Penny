export type CurrencyCode = string;

export interface Money {
  readonly currency: CurrencyCode;
  readonly minor: bigint;
}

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
const EIGHT_DECIMALS = new Set(["BTC", "ETH", "SOL"]);
const SIX_DECIMALS = new Set(["USDT", "USDC", "XRP"]);

export class MoneyError extends Error {
  constructor(
    message: string,
    readonly code:
      "bad_money" | "money_precision" | "money_magnitude" | "currency_mismatch" | "bad_rate",
  ) {
    super(message);
    this.name = "MoneyError";
  }
}

export function currencyDecimals(currency: CurrencyCode): number {
  const code = currency.toUpperCase();
  if (ZERO_DECIMALS.has(code)) return 0;
  if (THREE_DECIMALS.has(code)) return 3;
  if (EIGHT_DECIMALS.has(code)) return 8;
  if (SIX_DECIMALS.has(code)) return 6;
  return 2;
}

export function money(currency: CurrencyCode, minor: bigint | number | string): Money {
  const value = typeof minor === "bigint" ? minor : BigInt(minor);
  return { currency: currency.toUpperCase(), minor: value };
}

export function zeroMoney(currency: CurrencyCode): Money {
  return money(currency, 0n);
}

export function isZeroMoney(value: Money): boolean {
  return value.minor === 0n;
}

export function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new MoneyError(`Cannot combine ${a.currency} and ${b.currency}`, "currency_mismatch");
  }
}

export function addMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { currency: a.currency, minor: a.minor + b.minor };
}

export function subMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { currency: a.currency, minor: a.minor - b.minor };
}

export function negateMoney(a: Money): Money {
  return { currency: a.currency, minor: -a.minor };
}

export function sumMoney(values: Money[], currency?: CurrencyCode): Money {
  if (values.length === 0) {
    if (!currency) throw new MoneyError("An empty sum needs a currency", "bad_money");
    return zeroMoney(currency);
  }
  return values.slice(1).reduce((total, value) => addMoney(total, value), values[0]);
}

/** Parses a major-unit decimal string or number into exact minor units. */
export function parseMoneyToMinor(value: string | number, currency: CurrencyCode): bigint {
  const decimals = currencyDecimals(currency);
  let text: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new MoneyError("Invalid amount", "bad_money");
    text = String(value);
  } else {
    text = value.trim();
  }
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) throw new MoneyError("Invalid amount", "bad_money");
  const [, sign, whole, fraction = ""] = match;
  if (fraction.length > decimals) {
    throw new MoneyError(`Amount has more than ${decimals} decimals`, "money_precision");
  }
  const digits = `${whole}${fraction.padEnd(decimals, "0")}`.replace(/^0+(?=\d)/, "");
  const minor = BigInt(digits);
  const signed = sign === "-" ? -minor : minor;
  if (signed > 10_000_000_000_000_000n || signed < -10_000_000_000_000_000n) {
    throw new MoneyError("Amount is too large", "money_magnitude");
  }
  return signed;
}

export function moneyFromDecimal(value: string | number, currency: CurrencyCode): Money {
  return money(currency, parseMoneyToMinor(value, currency));
}

/** Canonical decimal string, always with the currency's exact number of decimals. */
export function toDecimalString(value: Money): string {
  const decimals = currencyDecimals(value.currency);
  const negative = value.minor < 0n;
  const absolute = negative ? -value.minor : value.minor;
  const digits = absolute.toString().padStart(decimals + 1, "0");
  const cut = digits.length - decimals;
  const text = decimals === 0 ? digits : `${digits.slice(0, cut)}.${digits.slice(cut)}`;
  return negative ? `-${text}` : text;
}

function roundHalfEven(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new MoneyError("Denominator must be positive", "bad_money");
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  const quotient = absolute / denominator;
  const remainder = absolute % denominator;
  let rounded = quotient;
  const doubled = remainder * 2n;
  if (doubled > denominator) rounded += 1n;
  else if (doubled === denominator && quotient % 2n !== 0n) rounded += 1n;
  return negative ? -rounded : rounded;
}

interface Decimal {
  numerator: bigint;
  denominator: bigint;
}

function parseDecimal(value: string | number, what: string): Decimal {
  const text = typeof value === "number" ? String(value) : value.trim();
  const match = /^([+-]?)(\d+)(?:\.(\d{1,12}))?$/.exec(text);
  if (!match) throw new MoneyError(`Invalid ${what}`, "bad_rate");
  const [, sign, whole, fraction = ""] = match;
  const numerator = BigInt(`${whole}${fraction}`);
  return {
    numerator: sign === "-" ? -numerator : numerator,
    denominator: 10n ** BigInt(fraction.length),
  };
}

/**
 * Multiplies an amount by a decimal rate and rounds once, half-to-even. A rate is never silently
 * treated as zero; a missing or invalid rate throws.
 */
export function scaleMoney(value: Money, rate: string | number, currency = value.currency): Money {
  const parsed = parseDecimal(rate, "rate");
  if (parsed.numerator <= 0n) throw new MoneyError("Rate must be positive", "bad_rate");
  const result = roundHalfEven(value.minor * parsed.numerator, parsed.denominator);
  return { currency: currency.toUpperCase(), minor: result };
}

/** Converts using an ILS-per-unit rate; the caller owns the rate's as-of date. */
export function convertMoney(
  value: Money,
  rate: string | number,
  targetCurrency: CurrencyCode,
): Money {
  return scaleMoney(value, rate, targetCurrency);
}

/** Divides by a decimal divisor and rounds once, half-to-even. */
export function divideMoney(
  value: Money,
  divisor: string | number,
  currency = value.currency,
): Money {
  const parsed = parseDecimal(divisor, "divisor");
  if (parsed.numerator <= 0n) throw new MoneyError("Divisor must be positive", "bad_rate");
  const result = roundHalfEven(value.minor * parsed.denominator, parsed.numerator);
  return { currency: currency.toUpperCase(), minor: result };
}

/**
 * Splits an amount by weights using the largest-remainder method. The parts always sum exactly to
 * the original minor amount; no cent is created or lost.
 */
export function allocateMoney(total: Money, weights: number[]): Money[] {
  if (weights.length === 0) return [];
  if (weights.some((weight) => !Number.isFinite(weight) || weight < 0)) {
    throw new MoneyError("Weights must be finite and non-negative", "bad_money");
  }
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  if (weightTotal <= 0) throw new MoneyError("Weights must have a positive total", "bad_money");
  const minor = Number(total.minor);
  if (!Number.isSafeInteger(minor)) {
    throw new MoneyError("Allocation needs a safe integer amount", "money_magnitude");
  }
  const exact = weights.map((weight) => (minor * weight) / weightTotal);
  const floors = exact.map((value) => Math.floor(value));
  let remainder = minor - floors.reduce((sum, value) => sum + value, 0);
  const order = exact
    .map((value, index) => ({ index, fraction: value - floors[index] }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const { index } of order) {
    if (remainder <= 0) break;
    floors[index] += 1;
    remainder -= 1;
  }
  return floors.map((value) => money(total.currency, BigInt(value)));
}
