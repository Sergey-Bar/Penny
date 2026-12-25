// Per-child spending summary and investments (pure, unit-tested).
import { isCalendarDate } from "./dates";
import { IL } from "./il-defaults";
import { projectBalance } from "./project-balance";

type CostHome = "own" | "other";
export interface ChildRow {
  date: string;
  amount: number;
  category: string | null;
  /** "own" = this household; "other" = amounts the other parent logged. */
  home?: CostHome;
}
export interface ChildSummary {
  month: number;
  year: number;
  top: { category: string | null; total: number }[];
}
interface HomeCostTotal {
  month: number;
  year: number;
}
export interface ChildCostByHome {
  own: HomeCostTotal;
  other: HomeCostTotal;
  total: HomeCostTotal;
  /** True when at least one row came from the other home. */
  hasOther: boolean;
}

function sumRows(rows: ChildRow[], month: string): HomeCostTotal {
  const year = month.slice(0, 4);
  let m = 0;
  let y = 0;
  for (const r of rows) {
    if (!r.date.startsWith(year)) continue;
    y -= r.amount;
    if (r.date.startsWith(month)) m -= r.amount;
  }
  return { month: m, year: y };
}

/** Spent this month (`month` = YYYY-MM) and this year, plus the year's top 3 categories. Refunds reduce totals. */
export function childSummary(rows: ChildRow[], month: string): ChildSummary {
  const { month: m, year: y } = sumRows(rows, month);
  const yearKey = month.slice(0, 4);
  const cats = new Map<string | null, number>();
  for (const r of rows) {
    if (!r.date.startsWith(yearKey)) continue;
    cats.set(r.category, (cats.get(r.category) ?? 0) - r.amount);
  }
  const top = [...cats]
    .map(([category, total]) => ({ category, total }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);
  return { month: m, year: y, top };
}

/** Splits a child's costs into this household and the other home, keeping each source visible. */
export function childCostByHome(rows: ChildRow[], month: string): ChildCostByHome {
  const own = sumRows(
    rows.filter((r) => (r.home ?? "own") === "own"),
    month,
  );
  const other = sumRows(
    rows.filter((r) => r.home === "other"),
    month,
  );
  return {
    own,
    other,
    total: { month: own.month + other.month, year: own.year + other.year },
    hasOther: rows.some((r) => r.home === "other"),
  };
}

// ---- Investments for a child ----

/** The state's monthly deposit per child (savings for every child); the parent may add the same again. */
export const STATE_MONTHLY_PER_CHILD = IL.childSavings.stateMonthly;
export const KID_TRACKS = ["low", "medium", "high", "halacha", "bank"] as const;
export type KidTrack = (typeof KID_TRACKS)[number];

export interface OtherHomeCost {
  /** YYYY-MM-DD. */
  date: string;
  amount: number;
  category: string | null;
}

export interface KidPlan {
  /** Household member id (role "child"). */
  memberId: string;
  /** Current balance of the state savings account, as you read it. */
  stateValue: number;
  track: KidTrack;
  /** Parent matches the state's deposit from child allowance. */
  doubling: boolean;
  /** Parent's own monthly deposit for this child (e.g. an investment provident fund). */
  extraMonthly: number;
  /** Expected yearly return, % (editable). */
  returnPct: number;
  /** Holdings from the assets list set aside for this child. */
  assetIds: number[];
  /** Costs the other parent logged; entered by hand, never synced or inferred. */
  otherHomeCosts: OtherHomeCost[];
}

/**
 * Value at 18 and 21. State account: deposits until 18, then growth only.
 * Parent money (holdings + extra monthly) keeps its deposits to 21. No fees, no taxes, no bonuses.
 */
export function kidProjection(
  p: Pick<KidPlan, "stateValue" | "doubling" | "extraMonthly" | "returnPct">,
  holdings: number,
  age: number,
) {
  const r = p.returnPct / 100;
  const to18 = Math.max(0, 18 - age),
    to21 = Math.max(0, 21 - age);
  const stateMonthly = STATE_MONTHLY_PER_CHILD * (p.doubling ? 2 : 1);
  const state18 = projectBalance(p.stateValue, stateMonthly, to18, r, 0, 0);
  const state21 = projectBalance(state18, 0, to21 - to18, r, 0, 0);
  const parent18 = projectBalance(holdings, p.extraMonthly, to18, r, 0, 0);
  const parent21 = projectBalance(holdings, p.extraMonthly, to21, r, 0, 0);
  return {
    state18,
    state21,
    parent18,
    parent21,
    at18: state18 + parent18,
    at21: state21 + parent21,
  };
}

const numeric = (v: unknown) =>
  typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
const num = (v: unknown, max: number) => {
  const n = numeric(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : 0;
};
function parseOtherHomeCosts(raw: unknown): OtherHomeCost[] {
  return (Array.isArray(raw) ? raw : [])
    .filter(
      (c): c is Record<string, unknown> =>
        !!c &&
        typeof c === "object" &&
        isCalendarDate(c.date) &&
        Number.isFinite(numeric(c.amount)) &&
        numeric(c.amount) >= 0,
    )
    .slice(0, 100)
    .map((c) => ({
      date: String(c.date),
      amount: Math.min(1e8, numeric(c.amount)),
      category:
        typeof c.category === "string" && c.category.trim() ? c.category.trim().slice(0, 80) : null,
    }));
}

/** Validate kid plans from the client or storage. */
export function parseKids(raw: unknown): KidPlan[] {
  return (Array.isArray(raw) ? raw : [])
    .filter(
      (k): k is Record<string, unknown> =>
        !!k && typeof k === "object" && typeof k.memberId === "string" && !!k.memberId,
    )
    .slice(0, 20)
    .map((k) => ({
      memberId: String(k.memberId).slice(0, 40),
      stateValue: num(k.stateValue, 1e8),
      track: KID_TRACKS.includes(k.track as KidTrack) ? (k.track as KidTrack) : "medium",
      doubling: k.doubling === true,
      extraMonthly: num(k.extraMonthly, 1e6),
      returnPct:
        k.returnPct == null || !Number.isFinite(numeric(k.returnPct))
          ? 4
          : Math.min(15, Math.max(0, numeric(k.returnPct))),
      assetIds: (Array.isArray(k.assetIds) ? k.assetIds : [])
        .filter((n): n is number => Number.isSafeInteger(n) && n > 0)
        .slice(0, 50),
      otherHomeCosts: parseOtherHomeCosts(k.otherHomeCosts),
    }));
}
