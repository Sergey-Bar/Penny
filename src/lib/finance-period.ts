import {
  budgetMonthByKey as coreBudgetMonthByKey,
  budgetMonthRange as coreBudgetMonthRange,
  shiftBudgetMonthKey as coreShiftBudgetMonthKey,
} from "@penny/core/period";
import { addDays, dayDiff, monthDay } from "./balance-forecast";

/**
 * The household's own month: it starts on the plan's monthStartDay (salary or card-bill day), not
 * on the 1st. Budgets, recaps and the bot read this one range, so the same month means the same
 * dates everywhere.
 */
export interface BudgetMonth {
  /** YYYY-MM of the calendar month the period starts in. */
  key: string;
  from: string;
  to: string;
}

const clampDay = (day: unknown) => {
  const n =
    typeof day === "number"
      ? day
      : typeof day === "string" && /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(day.trim())
        ? Number(day.trim())
        : Number.NaN;
  return Number.isFinite(n) ? Math.max(1, Math.min(28, Math.trunc(n))) : 1;
};
const pad = (n: number) => String(n).padStart(2, "0");

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True only for a real calendar date, so 2026-02-30 is rejected. */
export function isISODate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const instant = new Date(Date.UTC(year, month - 1, day));
  return (
    instant.getUTCFullYear() === year &&
    instant.getUTCMonth() === month - 1 &&
    instant.getUTCDate() === day
  );
}

function isoDayInZone(date: Date, timeZone = "Asia/Jerusalem"): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function dayOf(value: string | Date, timeZone?: string): string {
  if (value instanceof Date) return isoDayInZone(value, timeZone);
  return isISODate(value) ? value : isoDayInZone(new Date(), timeZone);
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * The calendar month containing `now`, in the household's time zone. This is the default meaning of
 * "this month" on transactions, the dashboard, reports and `/api/summary`.
 */
export function calendarMonthRange(now: string | Date, timeZone?: string): BudgetMonth {
  const iso = dayOf(now, timeZone);
  const [year, month] = iso.split("-").map(Number);
  const key = `${year}-${pad(month)}`;
  return { key, from: `${key}-01`, to: `${key}-${pad(lastDayOfMonth(year, month))}` };
}

/**
 * The workspace budget period containing `anchor`. `anchor` may be an ISO day or a YYYY-MM key.
 * Budget screens pass this explicitly; every other screen uses `calendarMonthRange`.
 */
export function budgetPeriodRange(startDay: number, anchor: string | Date): BudgetMonth {
  if (typeof anchor === "string" && /^\d{4}-\d{2}$/.test(anchor)) {
    return budgetMonthByKey(startDay, anchor);
  }
  return budgetMonthRange(startDay, dayOf(anchor));
}

type PeriodBasis = "calendar" | "budget";

export interface ResolvedPeriod extends BudgetMonth {
  basis: PeriodBasis;
  /** A short label for the range; the caller localizes the month names where it can. */
  label: string;
}

export interface ResolvePeriodInput {
  from?: string | null;
  to?: string | null;
  basis?: string | null;
  monthStartDay?: number;
  /** Active budget schedule; a plan without one keeps the legacy monthly start day. */
  schedule?: BudgetSchedule;
  now?: string | Date;
  timeZone?: string;
}

const monthName = (iso: string) => {
  const [year, month] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
};

/**
 * One contract for every "this month" caller. Explicit from/to are honoured as given (a reversed
 * range is sorted); with only one endpoint the range is that calendar month side. With neither, the
 * current calendar month is used. `basis: "budget"` opts a budget screen into the workspace period.
 */
export function resolvePeriod(input: ResolvePeriodInput = {}): ResolvedPeriod {
  const now = input.now ?? new Date();
  const nowIso = dayOf(now, input.timeZone);
  const basis: PeriodBasis = input.basis === "budget" ? "budget" : "calendar";
  const from = isISODate(input.from) ? input.from : null;
  const to = isISODate(input.to) ? input.to : null;

  if (basis === "budget") {
    const schedule =
      input.schedule ??
      normalizeBudgetSchedule(
        { kind: "monthly", anchorDay: input.monthStartDay ?? 1, weekStart: 0 },
        input.monthStartDay ?? 1,
      );
    if (schedule.kind === "monthly") {
      const range = budgetPeriodRange(schedule.anchorDay, from ?? to ?? nowIso);
      return { ...range, basis, label: monthName(range.from) };
    }
    const period = budgetSchedulePeriod(schedule, from ? from.slice(0, 10) : (to ?? nowIso), 0);
    return {
      key: period.key,
      from: period.from,
      to: period.to,
      basis,
      label: period.key,
    };
  }

  let resolvedFrom: string;
  let resolvedTo: string;
  if (from && to) {
    resolvedFrom = from <= to ? from : to;
    resolvedTo = from <= to ? to : from;
  } else if (from) {
    const month = calendarMonthRange(from);
    resolvedFrom = from;
    resolvedTo = month.to;
  } else if (to) {
    const month = calendarMonthRange(to);
    resolvedFrom = month.from;
    resolvedTo = to;
  } else {
    const month = calendarMonthRange(nowIso);
    resolvedFrom = month.from;
    resolvedTo = month.to;
  }

  const firstMonth = resolvedFrom.slice(0, 7);
  const lastMonth = resolvedTo.slice(0, 7);
  const label =
    firstMonth === lastMonth
      ? monthName(resolvedFrom)
      : `${monthName(resolvedFrom)} - ${monthName(resolvedTo)}`;
  return { key: firstMonth, from: resolvedFrom, to: resolvedTo, basis, label };
}

/** One active budget period for every screen: schedule, dates, basis and a short label. */
export interface ActiveBudgetPeriod {
  schedule: BudgetSchedule;
  period: BudgetSchedulePeriod;
  basis: PeriodBasis;
  label: string;
}

/** The active period for a plan at `now` (or `now` shifted by whole periods). */
export function activeBudgetPeriodOf(
  plan: { budgetSchedule?: unknown; monthStartDay?: number } | null | undefined,
  now: string | Date,
  offset = 0,
): ActiveBudgetPeriod {
  const schedule = budgetScheduleOf(plan);
  const today = typeof now === "string" ? dayOf(now) : dayOf(now);
  const period = budgetSchedulePeriod(schedule, today, offset);
  const label = schedule.kind === "monthly" ? monthName(period.from) : period.key;
  return { schedule, period, basis: "budget", label };
}

/** The period that starts in the calendar month `key`. */
export const shiftBudgetMonthKey = coreShiftBudgetMonthKey;

/** The period that starts in the calendar month `key`. */
export function budgetMonthByKey(startDay: number, key: string): BudgetMonth {
  return coreBudgetMonthByKey(startDay, key);
}

/** The period containing `today`, shifted back `offset` periods (0 = current). */
export function budgetMonthRange(startDay: number, today: string, offset = 0): BudgetMonth {
  return coreBudgetMonthRange(startDay, today, offset);
}

/** How much of the period has passed, 0..100. A period that has not started reads 0. */
export function elapsedPercent(today: string, from: string, to: string): number {
  if (today <= from) return 0;
  if (today >= to) return 100;
  const total = dayDiff(from, to) + 1;
  const done = dayDiff(from, today) + 1;
  return Math.min(100, Math.max(0, (done / total) * 100));
}

/** Whole days still left in the period, today included. */
export function daysLeft(today: string, to: string): number {
  return Math.max(0, dayDiff(today, to) + 1);
}

export interface BudgetLineView {
  categoryId: number;
  name: string;
  base: number;
  carryIn: number;
  moves: number;
  budget: number;
  rollover: RolloverRule;
  /** Optional sinking-fund target for this line. */
  goalAmount?: number | null;
  goalDue?: string | null;
}

export interface BudgetPeriodView {
  period: BudgetMonth;
  startDay: number;
  planned: number;
  spent: number;
  leftover: number;
  /** Income in the period, excluding internal transfers and loan drawdowns. */
  income?: number;
  /** Income minus the lines' base amounts; negative is shown in red and does not block assigning. */
  readyToAssign?: number;
}

export interface BudgetHistoryView extends BudgetPeriodView {
  carryIn: number;
  closed: boolean;
}

export interface BudgetPeriodPayload {
  view: BudgetPeriodView;
  lines: BudgetLineView[];
  history: BudgetHistoryView[];
}

export const ROLLOVER_RULES = ["none", "positive", "negative", "both"] as const;
export type RolloverRule = (typeof ROLLOVER_RULES)[number];

export const isRolloverRule = (value: unknown): value is RolloverRule =>
  typeof value === "string" && (ROLLOVER_RULES as readonly string[]).includes(value);

/**
 * What carries into the next period. Capped at one period's budget in each direction, so a single
 * mistake cannot blow up or fully fund the next month.
 */
export function carryAmount(rule: RolloverRule, leftover: number, base: number): number {
  if (rule === "none" || base <= 0 || !Number.isFinite(leftover)) return 0;
  const value =
    rule === "positive"
      ? Math.max(0, leftover)
      : rule === "negative"
        ? Math.min(0, leftover)
        : leftover;
  const capped = Math.max(-base, Math.min(base, value));
  return Math.round(capped * 100) / 100;
}

/** The effective budget for a category in a period: its base, what carried in, and any moves. */
export function effectiveBudget(base: number, carryIn: number, moves = 0): number {
  return Math.max(0, Math.round((base + carryIn + moves) * 100) / 100);
}

// ---- Budget schedules (099/4?) -------------------------------------------
// A household can budget by its salary month, by week or by half-month. Period keys stay strings;
// budget_periods.from/to remain the source of the dates, so no foreign key depends on the key format.

const BUDGET_SCHEDULE_KINDS = ["monthly", "weekly", "biweekly", "semimonthly"] as const;
type BudgetScheduleKind = (typeof BUDGET_SCHEDULE_KINDS)[number];

export interface BudgetSchedule {
  kind: BudgetScheduleKind;
  /** Monthly and semi-monthly first day (clamped to 1-28); ignored for weekly periods. */
  anchorDay: number;
  /** 0 = Sunday - 6 = Saturday, for weekly and biweekly periods. */
  weekStart: number;
}

export interface BudgetSchedulePeriod {
  key: string;
  from: string;
  to: string;
}

const ISO_DAY = 86_400_000;

export function normalizeBudgetSchedule(input: unknown, monthStartDay = 1): BudgetSchedule {
  const record = (input ?? {}) as Partial<BudgetSchedule>;
  const kind = BUDGET_SCHEDULE_KINDS.includes(record.kind as BudgetScheduleKind)
    ? (record.kind as BudgetScheduleKind)
    : "monthly";
  return {
    kind,
    anchorDay: clampDay(record.anchorDay ?? monthStartDay),
    weekStart:
      Number.isInteger(record.weekStart) && record.weekStart! >= 0 && record.weekStart! <= 6
        ? record.weekStart!
        : 0,
  };
}

/** The schedule of a plan; an old plan with only monthStartDay keeps its monthly boundary. */
export function budgetScheduleOf(
  plan: { budgetSchedule?: unknown; monthStartDay?: number } | null | undefined,
): BudgetSchedule {
  return normalizeBudgetSchedule(plan?.budgetSchedule, plan?.monthStartDay ?? 1);
}

function weekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function isoWeek(date: string): { year: number; week: number } {
  const [y, m, d] = date.split("-").map(Number);
  const instant = new Date(Date.UTC(y, m - 1, d));
  const dayNumber = (instant.getUTCDay() + 6) % 7; // Monday = 0
  instant.setUTCDate(instant.getUTCDate() - dayNumber + 3); // Thursday of this ISO week
  const firstThursday = new Date(Date.UTC(instant.getUTCFullYear(), 0, 4));
  const firstDay = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDay + 3);
  return {
    year: instant.getUTCFullYear(),
    week: 1 + Math.round((instant.getTime() - firstThursday.getTime()) / (7 * ISO_DAY)),
  };
}

const weekKey = (start: string): string => {
  const { year, week } = isoWeek(start);
  return `${year}-W${String(week).padStart(2, "0")}`;
};

function periodForDate(
  schedule: BudgetSchedule,
  today: string,
  offset: number,
): BudgetSchedulePeriod {
  if (schedule.kind === "monthly") {
    const range = budgetMonthRange(schedule.anchorDay, today, offset);
    return { key: range.key, from: range.from, to: range.to };
  }
  if (schedule.kind === "weekly" || schedule.kind === "biweekly") {
    const start = addDays(
      today,
      -((weekday(today) - schedule.weekStart + 7) % 7) +
        offset * (schedule.kind === "weekly" ? 7 : 14),
    );
    const aligned =
      schedule.kind === "biweekly" &&
      Math.floor(Date.parse(`${start}T00:00:00Z`) / (7 * ISO_DAY)) % 2 !== 0
        ? addDays(start, -7)
        : start;
    const end = addDays(aligned, schedule.kind === "weekly" ? 6 : 13);
    const prefix = schedule.kind === "weekly" ? "W:" : "B:";
    return { key: `${prefix}${weekKey(aligned)}`, from: aligned, to: end };
  }
  // Semi-monthly: A starts on anchorDay and runs 14 days; B runs from day 15 of that cycle to
  // the day before the next anchorDay. A can spill into the next calendar month when anchorDay
  // is late, so classify by date against the neighbouring anchors instead of by day-of-month.
  const [y, m] = today.split("-").map(Number);
  const anchorStart = monthDay(y, m - 1, schedule.anchorDay);
  const prevStart = monthDay(y, m - 2, schedule.anchorDay);
  const prev = new Date(Date.UTC(y, m - 2, 1));
  const prevYear = prev.getUTCFullYear();
  const prevMonth0 = prev.getUTCMonth();
  let baseYear: number;
  let baseMonth0: number;
  let part: number;
  if (today >= anchorStart) {
    baseYear = y;
    baseMonth0 = m - 1;
    part = today < addDays(anchorStart, 14) ? 0 : 1;
  } else if (today < addDays(prevStart, 14)) {
    baseYear = prevYear;
    baseMonth0 = prevMonth0;
    part = 0;
  } else {
    baseYear = prevYear;
    baseMonth0 = prevMonth0;
    part = 1;
  }
  const index = (baseYear * 12 + baseMonth0) * 2 + part + offset;
  const monthIndex = Math.floor(index / 2);
  const year = Math.floor(monthIndex / 12);
  const month0 = ((monthIndex % 12) + 12) % 12;
  const periodPart = ((index % 2) + 2) % 2;
  const anchor = monthDay(year, month0, schedule.anchorDay);
  const from = periodPart === 0 ? anchor : addDays(anchor, 14);
  const to =
    periodPart === 0
      ? addDays(from, 13)
      : addDays(monthDay(year, month0 + 1, schedule.anchorDay), -1);
  return {
    key: `S:${year}-${String(month0 + 1).padStart(2, "0")}-${periodPart === 0 ? "A" : "B"}`,
    from,
    to,
  };
}

/** The period containing `today`, shifted by whole periods (0 = current). */
export function budgetSchedulePeriod(
  schedule: BudgetSchedule,
  today: string,
  offset = 0,
): BudgetSchedulePeriod {
  return periodForDate(normalizeBudgetSchedule(schedule), today, offset);
}

/** The next `count` periods starting at the current one, for assigning ahead. */
export function budgetSchedulePeriods(
  schedule: BudgetSchedule,
  today: string,
  count = 12,
): BudgetSchedulePeriod[] {
  return Array.from({ length: count }, (_, i) => budgetSchedulePeriod(schedule, today, i));
}

/**
 * Ready to Assign = income in the period minus the lines' base amounts. Carry-in is deliberately
 * excluded: it is last period's money already assigned, not new income. A negative value is shown
 * in red and does not block assigning.
 */
export function readyToAssign(income: number, lines: { base: number; carryIn?: number }[]): number {
  const assigned = lines.reduce((sum, line) => sum + line.base, 0);
  return Math.round((income - assigned) * 100) / 100;
}
