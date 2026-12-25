/**
 * Employee equity: RSUs, options and ESPP. Vesting, intrinsic value, exercise cost and the
 * concentration of employer stock in the portfolio. Estimates only; no trading and no advice.
 */

import { addMonths as addCalendarMonths, isCalendarDate } from "./dates";

type GrantKind = "rsu" | "option" | "espp";

export interface EquityGrant {
  id: string;
  kind: GrantKind;
  company: string;
  symbol: string | null;
  currency: string;
  grantDate: string;
  /** Total units under the grant. */
  totalUnits: number;
  /** Months from the grant date to full vesting. */
  vestingMonths: number;
  /** Months that must pass before any unit vests. */
  cliffMonths?: number;
  /** The exercise price per unit, for options. */
  strike?: number | null;
  /** ESPP purchase discount, percent. */
  discountPct?: number | null;
  /** Market price per unit in the grant currency, when known. */
  price?: number | null;
}

export interface VestingEvent {
  date: string;
  units: number;
  cumulative: number;
}

export interface GrantPosition {
  vestedUnits: number;
  unvestedUnits: number;
  vestedPct: number;
  nextVest: VestingEvent | null;
  value: number | null;
  exerciseCost: number | null;
  intrinsicValue: number | null;
  /** RSU value at the market price, or an option's intrinsic value. */
  totalValue: number | null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const round4 = (value: number) => Math.round(value * 1e4) / 1e4;

/** Add months to a YYYY-MM-DD date without timezone drift. */
export function addMonths(day: string, months: number): string {
  return addCalendarMonths(day, Math.max(0, Math.round(months)));
}

/** The vesting schedule in equal monthly slices, with an optional cliff. */
export function vestingSchedule(
  grant: Pick<EquityGrant, "grantDate" | "totalUnits" | "vestingMonths" | "cliffMonths">,
): VestingEvent[] {
  const months = Math.max(1, Math.round(grant.vestingMonths));
  const cliff = Math.min(months, Math.max(0, Math.round(grant.cliffMonths ?? 0)));
  const slice = grant.totalUnits / months;
  const events: VestingEvent[] = [];
  let cumulative = 0;
  for (let month = 1; month <= months; month++) {
    if (cliff > 0 && month < cliff) continue;
    const units =
      month === cliff && cliff > 1
        ? round4(slice * cliff)
        : month === months
          ? round4(grant.totalUnits - cumulative)
          : round4(slice);
    cumulative = round4(cumulative + units);
    events.push({ date: addMonths(grant.grantDate, month), units, cumulative });
  }
  return events;
}

/** Where a grant stands on a given day. */
export function grantPosition(grant: EquityGrant, asOf: string, fxRate = 1): GrantPosition {
  const schedule = vestingSchedule(grant);
  const vested = schedule.filter((event) => event.date <= asOf);
  const vestedUnits = vested.length ? vested[vested.length - 1].cumulative : 0;
  const next = schedule.find((event) => event.date > asOf) ?? null;
  const price =
    Number.isFinite(grant.price) && (grant.price as number) >= 0 ? (grant.price as number) : null;
  const strike =
    Number.isFinite(grant.strike) && (grant.strike as number) >= 0
      ? (grant.strike as number)
      : null;
  const fx = Number.isFinite(fxRate) && fxRate > 0 ? fxRate : 1;
  const value = price == null ? null : round2(vestedUnits * price * fx);
  const exerciseCost =
    grant.kind === "option" && strike != null ? round2(vestedUnits * strike * fx) : null;
  const intrinsicValue =
    grant.kind === "option" && price != null && strike != null
      ? round2(Math.max(0, vestedUnits * (price - strike) * fx))
      : null;
  return {
    vestedUnits: round4(vestedUnits),
    unvestedUnits: round4(Math.max(0, grant.totalUnits - vestedUnits)),
    vestedPct: grant.totalUnits > 0 ? round2((vestedUnits / grant.totalUnits) * 100) : 0,
    nextVest: next,
    value,
    exerciseCost,
    intrinsicValue,
    totalValue: grant.kind === "option" ? intrinsicValue : value,
  };
}

/** ESPP: the discount is income at purchase; the value is the market value minus the cost. */
export function esppValue(input: {
  units: number;
  marketPrice: number;
  discountPct: number;
  fxRate?: number;
}) {
  const units = Number.isFinite(input.units) ? Math.max(0, input.units) : 0;
  const price = Number.isFinite(input.marketPrice) ? Math.max(0, input.marketPrice) : 0;
  const discount = Number.isFinite(input.discountPct)
    ? Math.min(100, Math.max(0, input.discountPct)) / 100
    : 0;
  const fx =
    Number.isFinite(input.fxRate) && (input.fxRate as number) > 0 ? (input.fxRate as number) : 1;
  const purchasePrice = round2(price * (1 - discount));
  const cost = round2(units * purchasePrice * fx);
  const value = round2(units * price * fx);
  return {
    purchasePrice,
    cost,
    value,
    discountValue: round2(value - cost),
  };
}

/** The share of a portfolio held in one employer's stock. */
export function concentration(
  employerValue: number,
  portfolioValue: number,
): { share: number; level: "low" | "moderate" | "high" } {
  const employer = Number.isFinite(employerValue) ? Math.max(0, employerValue) : 0;
  const portfolio = Number.isFinite(portfolioValue) ? portfolioValue : 0;
  const share = portfolio > 0 ? round2((employer / portfolio) * 100) : 0;
  return { share, level: share >= 30 ? "high" : share >= 15 ? "moderate" : "low" };
}

/** Parse a grant from a request body or an import. */
export function parseEquityGrant(raw: unknown): Omit<EquityGrant, "id"> | string {
  const body = (raw ?? {}) as Record<string, unknown>;
  const text = (value: unknown, max: number) =>
    typeof value === "string" && value.trim() ? value.trim().slice(0, max) : "";
  const number = (value: unknown) => {
    if (value == null || value === "") return null;
    if (typeof value === "number") return value;
    return typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  };
  const kind = body.kind;
  if (kind !== "rsu" && kind !== "option" && kind !== "espp")
    return "kind must be rsu, option or espp";
  const company = text(body.company, 120);
  if (!company) return "company is required";
  if (!isCalendarDate(body.grantDate)) return "grantDate must be YYYY-MM-DD";
  const totalUnits = number(body.totalUnits);
  const vestingMonths = number(body.vestingMonths);
  if (!Number.isFinite(totalUnits) || (totalUnits as number) <= 0)
    return "totalUnits must be positive";
  if (!Number.isFinite(vestingMonths) || (vestingMonths as number) <= 0)
    return "vestingMonths must be positive";
  const strike = number(body.strike);
  const discount = number(body.discountPct);
  const price = number(body.price);
  const cliffMonths = number(body.cliffMonths) ?? 0;
  if (!Number.isFinite(cliffMonths) || cliffMonths < 0) return "cliffMonths must be zero or more";
  if (strike != null && (!Number.isFinite(strike) || strike < 0))
    return "strike must be zero or more";
  if (discount != null && (!Number.isFinite(discount) || discount < 0 || discount > 100))
    return "discountPct must be 0..100";
  if (price != null && (!Number.isFinite(price) || price < 0)) return "price must be zero or more";
  return {
    kind,
    company,
    symbol: text(body.symbol, 20) || null,
    currency: text(body.currency, 3).toUpperCase() || "USD",
    grantDate: body.grantDate,
    totalUnits: totalUnits as number,
    vestingMonths: vestingMonths as number,
    cliffMonths,
    strike,
    discountPct: discount,
    price,
  };
}
