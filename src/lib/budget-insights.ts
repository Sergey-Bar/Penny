/**
 * Budget insights: safe-to-spend, rollover, a gentle overspend alert inside quiet hours, and a
 * sinking fund. These functions calculate and decide when to speak; they never move money.
 */
import { isWithinQuietHours } from "./quiet-hours";

const round2 = (value: number) => Math.round(value * 100) / 100;
const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

export interface SafeToSpendInput {
  budget: number;
  spent: number;
  /** Committed but not yet charged (scheduled bills, installments). */
  committed?: number;
  /** Days left in the period including today. */
  daysLeft: number;
  /** Optional rollover balance carried into this period. */
  rollover?: number;
}

export interface SafeToSpend {
  remaining: number;
  daily: number;
  weekly: number;
  perDay: number;
  over: number;
  status: "on_track" | "tight" | "over";
}

/** The amount that is still safe to spend today and per week, after committed charges. */
export function safeToSpend(input: SafeToSpendInput): SafeToSpend {
  const rollover = Number.isFinite(input.rollover ?? 0) ? (input.rollover ?? 0) : 0;
  const budget = positive(input.budget) + rollover;
  const remaining = round2(budget - positive(input.spent) - Math.max(0, input.committed ?? 0));
  const days = Math.max(1, Math.round(positive(input.daysLeft)));
  const daily = round2(Math.max(0, remaining) / days);
  return {
    remaining,
    daily,
    weekly: round2(daily * 7),
    perDay: daily,
    over: round2(Math.max(0, -remaining)),
    status: remaining < 0 ? "over" : remaining <= budget * 0.1 ? "tight" : "on_track",
  };
}

export type RolloverRule = "none" | "positive" | "all";

/** The rollover carried into the next period. `positive` carries underspend, `all` carries both. */
export function rolloverBalance(input: {
  budget: number;
  spent: number;
  previousRollover?: number;
  rule: RolloverRule;
}): number {
  const previous = input.previousRollover ?? 0;
  const carried = Number.isFinite(previous) ? previous : 0;
  const difference = round2(positive(input.budget) + carried - positive(input.spent));
  if (input.rule === "none") return 0;
  if (input.rule === "positive") return round2(Math.max(0, difference));
  return difference;
}

export interface OverspendAlert {
  speak: boolean;
  level: "none" | "warning" | "over";
  message: string;
  usedPct: number;
}

/**
 * One overspend warning per period: speak at 80% of the budget, again only when it is over, and
 * never inside quiet hours. The caller persists "already spoke" so the alert is not repeated.
 */
export function overspendAlert(input: {
  category: string;
  budget: number;
  spent: number;
  now: Date;
  quietStart: string;
  quietEnd: string;
  alreadySpokeLevel?: "none" | "warning" | "over";
}): OverspendAlert {
  const budget = positive(input.budget);
  const usedPct = budget > 0 ? round2((positive(input.spent) / budget) * 100) : 0;
  const level = usedPct >= 100 ? "over" : usedPct >= 80 ? "warning" : "none";
  const quiet = isWithinQuietHours(input.now, input.quietStart, input.quietEnd);
  const already = input.alreadySpokeLevel ?? "none";
  const rank = { none: 0, warning: 1, over: 2 };
  const speak = level !== "none" && !quiet && rank[level] > rank[already];
  return {
    speak,
    level,
    message:
      level === "over"
        ? `${input.category} is over its budget (${usedPct}% used).`
        : level === "warning"
          ? `${input.category} has used ${usedPct}% of its budget.`
          : "",
    usedPct,
  };
}

/** A sinking fund: the monthly amount needed to reach a known future cost. */
export function sinkingFund(input: { target: number; months: number; saved?: number }): {
  monthly: number;
  progressPct: number;
  target: number;
  months: number;
} {
  const target = positive(input.target);
  const months = Math.max(1, Math.round(positive(input.months)));
  const saved = positive(input.saved ?? 0);
  return {
    monthly: round2(Math.max(0, target - saved) / months),
    progressPct: target > 0 ? round2((saved / target) * 100) : 0,
    target: round2(target),
    months,
  };
}

/** A budget whose spending is unusual for the month so far, compared with the same day last month. */
export function paceWarning(input: {
  spent: number;
  budget: number;
  dayOfPeriod: number;
  daysInPeriod: number;
}): { pacePct: number; projected: number; warning: boolean } {
  const day = Math.max(1, Math.min(input.daysInPeriod, Math.round(input.dayOfPeriod)));
  const budget = positive(input.budget);
  const pace = day / Math.max(1, input.daysInPeriod);
  const projected = round2(positive(input.spent) / pace);
  return {
    pacePct: budget > 0 ? round2((projected / budget) * 100) : 0,
    projected,
    warning: budget > 0 && projected > budget * 1.1,
  };
}
