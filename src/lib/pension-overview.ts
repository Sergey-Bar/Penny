/**
 * Shared pension read model used by the investments page, the calendar, the suggestion feed
 * and the separation checklist. Pure functions so every rule can be unit-tested without a DB.
 *
 * The figures here come from the user's imported pension report or their own asset rows.
 * They are estimates, not actuarial values, and nothing in this module contacts a fund.
 */
import { addMonths } from "./dates";
import { IL } from "./il-defaults";
import { foundAction, type FoundAction } from "./life-tools";
import {
  parsePensionMeta,
  pensionDate,
  type PensionMeta,
  type PensionStatus,
} from "./pension-meta";

const PENSION_ASSET_TYPES = ["pension", "provident", "study_fund"] as const;
type PensionAssetType = (typeof PENSION_ASSET_TYPES)[number];

export interface PensionSnapshot {
  date: string;
  valueIls: number;
}

/** The subset of an asset row the pension model needs. */
export interface PensionAssetLike {
  id: number;
  name: string;
  type: string;
  manualValue: number | null;
  valueIls?: number | null;
  isLiability?: boolean;
  feeDeposit: number | null;
  feeBalance: number | null;
  monthlyDeposit: number | null;
  details?: string | Record<string, unknown> | null;
  purchaseMonth?: string | null;
}

export interface PensionHolding {
  assetId: number;
  name: string;
  type: PensionAssetType;
  member: string | null;
  provider: string | null;
  status: PensionStatus;
  balance: number;
  balanceAsOf: string | null;
  joinDate: string | null;
  lastDeposit: string | null;
  regularDeposit: number | null;
  feeDeposit: number | null;
  feeBalance: number | null;
  liquidityDate: string | null;
  reportAsOf: string | null;
  reportId: string | null;
  /** Expected monthly annuity from the report, in today's terms; null means "not reported". */
  expectedAnnuity?: number | null;
  expectedAnnuityWithDeposits?: number | null;
}

function isPensionAssetType(type: string): type is PensionAssetType {
  return (PENSION_ASSET_TYPES as readonly string[]).includes(type);
}

function latestAt(points: PensionSnapshot[] | undefined, date?: string): PensionSnapshot | null {
  if (!points?.length) return null;
  let found: PensionSnapshot | null = null;
  for (const point of points) {
    if (date && point.date > date) break;
    found = point;
  }
  return found;
}

/**
 * Turn asset rows into pension holdings. Old rows without `details` still work:
 * the asset's own columns are the fallback for fees, deposits, balance and opening month.
 */
export function buildPensionHoldings(
  assets: PensionAssetLike[],
  snapshots: Map<number, PensionSnapshot[]> = new Map(),
  today?: string,
): PensionHolding[] {
  return assets.flatMap((asset) => {
    if (asset.isLiability || !isPensionAssetType(asset.type)) return [];
    const meta: PensionMeta = parsePensionMeta(asset.details);
    const snapshot = latestAt(snapshots.get(asset.id), today);
    const openingMonth = pensionDate(asset.purchaseMonth ? `${asset.purchaseMonth}-01` : null);
    const balanceAsOf = snapshot?.date ?? meta.reportAsOf ?? null;
    return [
      {
        assetId: asset.id,
        name: asset.name,
        type: asset.type,
        member: meta.member,
        provider: meta.provider,
        status: meta.status,
        balance: snapshot?.valueIls ?? asset.valueIls ?? asset.manualValue ?? 0,
        balanceAsOf,
        joinDate: meta.joinDate ?? openingMonth,
        lastDeposit: meta.lastDeposit,
        regularDeposit: asset.monthlyDeposit ?? meta.regularDeposit,
        feeDeposit: asset.feeDeposit ?? meta.feeDeposit,
        feeBalance: asset.feeBalance ?? meta.feeBalance,
        liquidityDate: meta.liquidityDate,
        reportAsOf: meta.reportAsOf,
        reportId: meta.reportId,
        expectedAnnuity: meta.expectedAnnuity,
        expectedAnnuityWithDeposits: meta.expectedAnnuityWithDeposits,
      },
    ];
  });
}

export interface InactiveFund {
  fund: PensionHolding;
  action: FoundAction;
}

/** Inactive pension funds with money in them, plus the generic lost-money action. */
export function inactivePensionFunds(holdings: PensionHolding[]): InactiveFund[] {
  const hasActive = holdings.some((h) => h.type === "pension" && h.status === "active");
  const kindOf = (type: PensionAssetType) =>
    type === "pension" ? "pension" : type === "provident" ? "gemel" : "hishtalmut";
  return holdings
    .filter((h) => h.status === "inactive" && h.balance > 0)
    .map((fund) => ({ fund, action: foundAction(kindOf(fund.type), hasActive) }));
}

export interface PensionLiquidity {
  assetId: number;
  name: string;
  amount: number;
  date: string;
  source: string;
  year: number;
}

/** Six years after the first deposit, unless the report itself states a liquidity date. */
export function studyFundLiquidityDate(
  fund: Pick<PensionHolding, "type" | "liquidityDate" | "joinDate" | "reportAsOf" | "lastDeposit">,
): string | null {
  if (fund.type !== "study_fund") return null;
  const stated = pensionDate(fund.liquidityDate);
  if (stated) return stated;
  const base = fund.joinDate ?? fund.reportAsOf ?? fund.lastDeposit;
  if (!base || pensionDate(base) == null) return null;
  return addMonths(base, IL.studyFundLiquidYears * 12);
}

/** Study funds with a known date, for the calendar and the small investments list. */
export function studyFundLiquidityEvents(holdings: PensionHolding[]): PensionLiquidity[] {
  return holdings.flatMap((fund) => {
    const date = studyFundLiquidityDate(fund);
    return date
      ? [
          {
            assetId: fund.assetId,
            name: fund.name,
            amount: fund.balance,
            date,
            source: IL.studyFundLiquidity.source,
            year: Number(date.slice(0, 4)),
          },
        ]
      : [];
  });
}

export interface PensionDepositGap {
  assetId: number;
  name: string;
  member: string | null;
  expectedMonth: string;
  lastDeposit: string | null;
  monthsMissing: number | null;
  thresholdMonths: number;
  reason: "late" | "missing";
  regularDeposit: number | null;
}

const monthIndex = (date: string) => {
  const [y, m] = date.slice(0, 7).split("-").map(Number);
  return y * 12 + (m - 1);
};

/**
 * An active fund with a regular deposit whose last deposit is at least `thresholdMonths`
 * months old (or missing entirely). Inactive funds never produce a card.
 */
export function pensionDepositGap(
  fund: Pick<
    PensionHolding,
    "assetId" | "name" | "member" | "status" | "regularDeposit" | "lastDeposit"
  >,
  today: string,
  thresholdMonths = 2,
): PensionDepositGap | null {
  if (fund.status !== "active" || !fund.regularDeposit || fund.regularDeposit <= 0) return null;
  const todayDay = pensionDate(today);
  if (!todayDay) return null;
  const todayMonth = todayDay.slice(0, 7);
  if (!fund.lastDeposit) {
    return {
      assetId: fund.assetId,
      name: fund.name,
      member: fund.member,
      expectedMonth: todayMonth,
      lastDeposit: null,
      monthsMissing: null,
      thresholdMonths,
      reason: "missing",
      regularDeposit: fund.regularDeposit,
    };
  }
  const lastDeposit = pensionDate(fund.lastDeposit);
  if (!lastDeposit) return null;
  const missing = monthIndex(todayDay) - monthIndex(lastDeposit);
  if (missing < Math.max(1, thresholdMonths)) return null;
  return {
    assetId: fund.assetId,
    name: fund.name,
    member: fund.member,
    expectedMonth: addMonths(lastDeposit, 1).slice(0, 7),
    lastDeposit,
    monthsMissing: missing,
    thresholdMonths,
    reason: "late",
    regularDeposit: fund.regularDeposit,
  };
}

export interface PensionDivisionRow {
  assetId: number;
  name: string;
  member: string | null;
  provider: string | null;
  type: PensionAssetType;
  status: PensionStatus;
  openedAfterStart: boolean;
  startBalance: number | null;
  startAsOf: string | null;
  separationBalance: number | null;
  separationAsOf: string | null;
}

/**
 * Balances at the start of the shared life and at separation. A fund opened after the
 * relationship started shows 0 at the start; a missing snapshot stays null (shown as "—")
 * instead of pretending the current balance was always there.
 */
export function pensionDivisionRows(
  holdings: PensionHolding[],
  startDate: string | null,
  separationDate: string | null,
  history: Record<number, PensionSnapshot[]> = {},
): PensionDivisionRow[] {
  return holdings.map((fund) => {
    const openedAfterStart = Boolean(startDate && fund.joinDate && fund.joinDate > startDate);
    const startPoint =
      startDate && !openedAfterStart ? latestAt(history[fund.assetId], startDate) : null;
    const separationPoint = separationDate ? latestAt(history[fund.assetId], separationDate) : null;
    const current =
      !separationDate && fund.balanceAsOf
        ? { date: fund.balanceAsOf, valueIls: fund.balance }
        : null;
    return {
      assetId: fund.assetId,
      name: fund.name,
      member: fund.member,
      provider: fund.provider,
      type: fund.type,
      status: fund.status,
      openedAfterStart,
      startBalance: openedAfterStart ? 0 : (startPoint?.valueIls ?? null),
      startAsOf: openedAfterStart ? null : (startPoint?.date ?? null),
      separationBalance: separationPoint?.valueIls ?? current?.valueIls ?? null,
      separationAsOf: separationPoint?.date ?? current?.date ?? null,
    };
  });
}

/** Rough year-to-date figure from the report's regular monthly deposit, for the ceiling tracker. */
export function reportedYearToDateDeposit(monthlyDeposit: number | null, today: string): number {
  if (!monthlyDeposit || monthlyDeposit <= 0) return 0;
  const month = Number(today.slice(5, 7));
  return Math.round(monthlyDeposit * (Number.isFinite(month) && month > 0 ? month : 1));
}
