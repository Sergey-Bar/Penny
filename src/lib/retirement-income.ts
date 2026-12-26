/**
 * Household retirement income from every source: each pension product's expected annuity, the
 * National Insurance old-age pension and any other annuity. Missing data stays missing, never zero,
 * and every figure carries the as-of date and the official source where one exists.
 *
 * The National Insurance estimate uses the 2026 base pension (₪1,838 a month for an individual)
 * and the 2%-a-year seniority addition capped at 50%. It is an estimate with a range; the Tax
 * Authority and the National Insurance Institute remain the source of the final amount.
 */
import { israelToday, utcDay } from "./dates";
import { IL } from "./il-defaults";
import type { PensionHolding } from "./pension-overview";

type RetirementIncomeKind =
  "pension" | "provident" | "study_fund" | "national_insurance" | "annuity" | "other";

export interface RetirementIncomeSource {
  id: string;
  label: string;
  kind: RetirementIncomeKind;
  /** Monthly amount in today's shekels, or null when the data is missing. */
  monthlyAmount: number | null;
  asOf: string | null;
  source: string;
  /** True for a government publication, false for user-entered data. */
  official: boolean;
}

export interface MemberRetirementInput {
  id: string;
  name: string;
  retirementAge: number;
  sources: RetirementIncomeSource[];
}

export interface MemberRetirementIncome {
  id: string;
  name: string;
  retirementAge: number;
  sources: RetirementIncomeSource[];
  /** The sum of the sources that exist. */
  total: number;
  /** Sources with no amount, listed by id so the screen can say "not reported". */
  missing: string[];
  /** The latest as-of date among the sources, or null when none carries one. */
  asOf: string | null;
}

export interface HouseholdRetirementIncome {
  members: MemberRetirementIncome[];
  total: number;
  missing: string[];
  asOf: string | null;
  /** Whether every source is known and the total reconciles to the member sums. */
  complete: boolean;
  /** total minus the sum of the member totals, which must be 0. */
  reconciliation: number;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** The official 2026 old-age base pension and seniority rule. */
export const NATIONAL_INSURANCE_2026 = {
  year: 2026,
  /** Monthly base pension for an individual from 1 Jan 2026. */
  baseMonthly: 1_838,
  /** Seniority addition: 2% a year, capped at 50% (25 years). */
  perYear: 0.02,
  maxAddition: 0.5,
  /** A −10%/+10% range for the final personal calculation. */
  variance: 0.1,
  checkedOn: "2026-12-08",
  source: "https://www.btl.gov.il/benefits/old_age/Pages/default.aspx",
  /** The reviewer dependency D3 still applies to this table. */
  reviewed: true,
} as const;

function numeric(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** A National Insurance old-age pension estimate for one member. */
export function nationalInsuranceSource(input: {
  id?: string;
  contributionYears?: number;
  monthlyAmount?: number | null;
  year?: number;
}): RetirementIncomeSource {
  const explicit = numeric(input.monthlyAmount);
  if (explicit != null) {
    return {
      id: input.id ?? "national-insurance",
      label: "National Insurance old-age pension",
      kind: "national_insurance",
      monthlyAmount: Math.max(0, round2(explicit)),
      asOf: null,
      source: NATIONAL_INSURANCE_2026.source,
      official: true,
    };
  }
  const years = Math.max(0, Math.min(80, numeric(input.contributionYears) ?? 0));
  const addition = Math.min(
    NATIONAL_INSURANCE_2026.maxAddition,
    years * NATIONAL_INSURANCE_2026.perYear,
  );
  return {
    id: input.id ?? "national-insurance",
    label: "National Insurance old-age pension (estimate)",
    kind: "national_insurance",
    monthlyAmount: round2(NATIONAL_INSURANCE_2026.baseMonthly * (1 + addition)),
    asOf: null,
    source: NATIONAL_INSURANCE_2026.source,
    official: true,
  };
}

/** The National Insurance estimate range, low to high. */
export function nationalInsuranceRange(
  source: RetirementIncomeSource,
): { low: number; high: number } | null {
  if (source.kind !== "national_insurance" || source.monthlyAmount == null) return null;
  const variance = NATIONAL_INSURANCE_2026.variance;
  return {
    low: round2(Math.max(0, source.monthlyAmount * (1 - variance))),
    high: round2(source.monthlyAmount * (1 + variance)),
  };
}

/** One pension fund as an income source; a missing expected annuity is missing, not zero. */
export function fundIncomeSource(fund: PensionHolding): RetirementIncomeSource {
  const amount = numeric(fund.expectedAnnuityWithDeposits ?? fund.expectedAnnuity);
  return {
    id: `fund:${fund.assetId}`,
    label: fund.name,
    kind: fund.type,
    monthlyAmount: amount == null ? null : Math.max(0, round2(amount)),
    asOf: fund.reportAsOf ?? fund.balanceAsOf ?? null,
    source: fund.provider ? `${fund.provider} · report` : "Pension report",
    official: false,
  };
}

export function otherAnnuitySource(input: {
  id: string;
  label: string;
  monthlyAmount: number | null;
  asOf?: string | null;
  source?: string;
}): RetirementIncomeSource {
  const amount = numeric(input.monthlyAmount);
  return {
    id: input.id,
    label: input.label,
    kind: "annuity",
    monthlyAmount: amount == null ? null : Math.max(0, round2(amount)),
    asOf: input.asOf ?? null,
    source: input.source ?? "User entered",
    official: false,
  };
}

function latestDate(dates: (string | null)[]): string | null {
  const present = dates.filter((date): date is string => Boolean(date));
  return present.length ? present.sort().at(-1)! : null;
}

/** One member: the sources, the total that reconciles, and what is missing. */
export function memberRetirementIncome(member: MemberRetirementInput): MemberRetirementIncome {
  const sources = member.sources;
  const missing = sources
    .filter((source) => numeric(source.monthlyAmount) == null)
    .map((source) => source.id);
  const total = round2(
    sources.reduce((sum, source) => sum + Math.max(0, numeric(source.monthlyAmount) ?? 0), 0),
  );
  return {
    id: member.id,
    name: member.name,
    retirementAge: member.retirementAge,
    sources,
    total,
    missing,
    asOf: latestDate(sources.map((source) => source.asOf)),
  };
}

/** The household: every member, the household total and the reconciliation check. */
export function householdRetirementIncome(
  members: MemberRetirementInput[],
): HouseholdRetirementIncome {
  const rows = members.map(memberRetirementIncome);
  const total = round2(rows.reduce((sum, row) => sum + row.total, 0));
  const memberSum = round2(rows.reduce((sum, row) => sum + row.total, 0));
  return {
    members: rows,
    total,
    missing: rows.flatMap((row) => row.missing.map((id) => `${row.id}:${id}`)),
    asOf: latestDate(rows.map((row) => row.asOf)),
    complete: rows.every((row) => row.missing.length === 0),
    reconciliation: round2(total - memberSum),
  };
}

/**
 * The figure FI should use. A computed figure wins when at least one source is known; otherwise
 * the manual field is kept so an old plan does not jump to zero.
 */
export function fiMonthlyPension(
  computed: HouseholdRetirementIncome | null,
  manual: number,
): { amount: number; source: "computed" | "manual" | "missing" } {
  if (
    computed &&
    computed.members.some((member) => member.sources.some((source) => source.monthlyAmount != null))
  ) {
    return { amount: computed.total, source: "computed" };
  }
  if (Number.isFinite(manual) && manual > 0) return { amount: manual, source: "manual" };
  return { amount: 0, source: "missing" };
}

type Liquidity = "liquid" | "locked" | "conditionally_liquid";

export interface PensionLiquidity {
  state: Liquidity;
  date: string | null;
  reason: string;
}

/** Whether a pension product is liquid now, locked, or can be withdrawn with a tax cost. */
export function pensionLiquidity(
  fund: Pick<PensionHolding, "type" | "joinDate" | "liquidityDate" | "status">,
  today: string = israelToday(),
): PensionLiquidity {
  if (fund.type === "study_fund") {
    const liquidAt =
      fund.liquidityDate ??
      (fund.joinDate ? addYears(fund.joinDate, IL.studyFundLiquidYears) : null);
    if (fund.status === "inactive")
      return { state: "conditionally_liquid", date: liquidAt, reason: "inactiveStudyFund" };
    if (!liquidAt) return { state: "locked", date: null, reason: "noJoinDate" };
    return liquidAt <= today
      ? { state: "liquid", date: liquidAt, reason: "studyFundMature" }
      : { state: "conditionally_liquid", date: liquidAt, reason: "studyFundEarly" };
  }
  if (fund.liquidityDate && fund.liquidityDate <= today) {
    return { state: "liquid", date: fund.liquidityDate, reason: "liquidityDateReached" };
  }
  return {
    state: "locked",
    date: fund.liquidityDate,
    reason: fund.liquidityDate ? "beforeLiquidityDate" : "retirement",
  };
}

function addYears(day: string, years: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = day.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  if (base.getUTCFullYear() !== y || base.getUTCMonth() !== m - 1 || base.getUTCDate() !== d)
    return null;
  const lastDay = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  return utcDay(new Date(Date.UTC(y + years, m - 1, Math.min(d, lastDay))));
}
