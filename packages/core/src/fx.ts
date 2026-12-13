import { divideMoney, scaleMoney, type Money } from "./money";

export interface FxRate {
  /** ILS per one unit of `currency`, with its as-of date. */
  readonly currency: string;
  readonly ilsPerUnit: string;
  readonly asOf: string;
}

export class MissingFxRateError extends Error {
  constructor(
    readonly currency: string,
    readonly asOf: string,
  ) {
    super(`No FX rate for ${currency} at ${asOf}`);
    this.name = "MissingFxRateError";
  }
}

export function rateFrom(rates: readonly FxRate[], currency: string, asOf: string): string {
  const rate = rates.find(
    (candidate) =>
      candidate.currency.toUpperCase() === currency.toUpperCase() && candidate.asOf === asOf,
  );
  if (!rate) throw new MissingFxRateError(currency, asOf);
  return rate.ilsPerUnit;
}

/** Converts through ILS; a missing rate throws and the amount is rounded once at the end. */
export function convertMinor(
  value: Money,
  targetCurrency: string,
  rates: readonly FxRate[],
  asOf: string,
): Money {
  const target = targetCurrency.toUpperCase();
  if (value.currency === target) return { ...value, currency: target };
  const sourceRate = rateFrom(rates, value.currency, asOf);
  const targetRate = rateFrom(rates, target, asOf);
  return divideMoney(scaleMoney(value, sourceRate, "ILS"), targetRate, target);
}

/** ILS-per-unit cross rate: how many target units one source unit buys. */
export function crossRate(sourceRate: string, targetRate: string): string {
  const source = Number(sourceRate);
  const target = Number(targetRate);
  if (!Number.isFinite(source) || !Number.isFinite(target) || target <= 0) {
    throw new Error("Invalid cross rate");
  }
  return String(source / target);
}
