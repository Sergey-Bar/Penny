/**
 * Daily cash-flow analytics. Amounts use the app's sign convention: expenses are negative,
 * income is positive. One pass produces the series, the burn rate, the month-end projection,
 * anomalies and the category/payee split.
 */
import { addDays, daysBetween, endOfMonth } from "./dates";

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export interface DailyTransaction {
  /** Any ISO date-time; only the first ten characters are used. */
  date: string;
  /** Negative for spending, positive for income. */
  amount: number;
  category?: string;
  payee?: string;
  account?: string;
  excluded?: boolean;
}

export interface DailyPoint {
  date: string;
  spend: number;
  income: number;
  net: number;
}

export interface BreakdownRow {
  label: string;
  amount: number;
  share: number;
}

export interface DailyAnalytics {
  from: string;
  to: string;
  days: number;
  totalSpend: number;
  totalIncome: number;
  net: number;
  averageDailySpend: number;
  burnRate30: number;
  projectedMonthEnd: number;
  runwayDays: number | null;
  anomalies: DailyPoint[];
  byCategory: BreakdownRow[];
  byPayee: BreakdownRow[];
  series: DailyPoint[];
}

export interface DailyAnalyticsInput {
  transactions: readonly DailyTransaction[];
  from?: string;
  to?: string;
  /** Current liquid cash; enables runwayDays. */
  balance?: number;
  /** Optional override for "today" inside the range. */
  today?: string;
}

/** The rows the v3 ledger returns: signed charged amounts, a Date or ISO date, optional category. */
export interface LedgerRowLike {
  date: string | Date;
  chargedAmount: string | number;
  description: string;
  categoryName?: string | null;
  isExcluded?: boolean;
  flowType?: string;
}

/** Normalise the ledger to the signed convention the engine uses (expense negative, income positive). */
export function toDailyTransactions(rows: readonly LedgerRowLike[]): DailyTransaction[] {
  return rows.map((row) => ({
    date:
      typeof row.date === "string" ? row.date.slice(0, 10) : row.date.toISOString().slice(0, 10),
    amount: Number(row.chargedAmount),
    category: row.categoryName ?? undefined,
    payee: row.description,
    excluded: Boolean(row.isExcluded) || row.flowType === "transfer",
  }));
}

function dayOf(value: string): string {
  return value.slice(0, 10);
}

function emptyPoint(date: string): DailyPoint {
  return { date, spend: 0, income: 0, net: 0 };
}

function breakdown(totals: Map<string, number>, total: number): BreakdownRow[] {
  return [...totals.entries()]
    .map(([label, amount]) => ({
      label,
      amount: round2(amount),
      share: total > 0 ? round2((amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function dailyAnalytics(input: DailyAnalyticsInput): DailyAnalytics {
  const usable = input.transactions.filter(
    (transaction) => !transaction.excluded && Number.isFinite(transaction.amount),
  );
  const dates = usable.map((transaction) => dayOf(transaction.date)).filter((date) => date);
  const from = input.from ?? dates.sort()[0] ?? "";
  const to = input.to ?? dates.sort().at(-1) ?? "";
  if (!from || !to) throw new Error("dailyAnalytics needs a valid from and to date");
  if (daysBetween(from, to) < 0) throw new Error("dailyAnalytics from must be before to");

  const days = daysBetween(from, to) + 1;
  const series: DailyPoint[] = [];
  const points = new Map<string, DailyPoint>();
  for (let index = 0; index < days; index += 1) {
    const date = addDays(from, index);
    const point = emptyPoint(date);
    series.push(point);
    points.set(date, point);
  }

  const categoryTotals = new Map<string, number>();
  const payeeTotals = new Map<string, number>();
  let totalSpend = 0;
  let totalIncome = 0;
  for (const transaction of usable) {
    const date = dayOf(transaction.date);
    const point = points.get(date);
    if (!point) continue;
    if (transaction.amount < 0) {
      const spend = -transaction.amount;
      point.spend += spend;
      totalSpend += spend;
      if (transaction.category) {
        categoryTotals.set(
          transaction.category,
          (categoryTotals.get(transaction.category) ?? 0) + spend,
        );
      }
      if (transaction.payee) {
        payeeTotals.set(transaction.payee, (payeeTotals.get(transaction.payee) ?? 0) + spend);
      }
    } else {
      point.income += transaction.amount;
      totalIncome += transaction.amount;
    }
  }
  for (const point of series) {
    point.spend = round2(point.spend);
    point.income = round2(point.income);
    point.net = round2(point.income - point.spend);
  }

  const averageDailySpend = days > 0 ? totalSpend / days : 0;
  const lastThirtyStart = daysBetween(from, to) > 29 ? addDays(to, -29) : from;
  const burn30Days = series.filter((point) => point.date >= lastThirtyStart);
  const burnRate30 = burn30Days.length
    ? burn30Days.reduce((sum, point) => sum + point.spend, 0) / burn30Days.length
    : 0;

  const monthEnd = endOfMonth(to);
  const remaining = Math.max(0, daysBetween(to, monthEnd));
  const monthStart = `${to.slice(0, 7)}-01`;
  const monthSpend = series
    .filter((point) => point.date >= monthStart && point.date <= to)
    .reduce((sum, point) => sum + point.spend, 0);
  const projectedMonthEnd = monthSpend + averageDailySpend * remaining;

  const spends = series.map((point) => point.spend);
  const mean = spends.length ? spends.reduce((sum, value) => sum + value, 0) / spends.length : 0;
  const variance = spends.length
    ? spends.reduce((sum, value) => sum + (value - mean) ** 2, 0) / spends.length
    : 0;
  const deviation = Math.sqrt(variance);
  const anomalies =
    days >= 7 && deviation > 0 ? series.filter((point) => point.spend > mean + 2 * deviation) : [];

  return {
    from,
    to,
    days,
    totalSpend: round2(totalSpend),
    totalIncome: round2(totalIncome),
    net: round2(totalIncome - totalSpend),
    averageDailySpend: round2(averageDailySpend),
    burnRate30: round2(burnRate30),
    projectedMonthEnd: round2(projectedMonthEnd),
    runwayDays:
      input.balance !== undefined && burnRate30 > 0
        ? round2(Math.max(0, input.balance) / burnRate30)
        : null,
    anomalies,
    byCategory: breakdown(categoryTotals, totalSpend),
    byPayee: breakdown(payeeTotals, totalSpend),
    series,
  };
}
