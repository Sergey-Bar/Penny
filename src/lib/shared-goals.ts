/**
 * Shared and recurring goals. A goal may belong to the household or to one member, may be funded
 * from one account or several, and may receive a monthly or yearly contribution. The projection
 * shows the reach month and what a change in the recurring amount does; it never moves money.
 */
import { addMonths, israelToday, monthKey } from "./dates";

type GoalVisibility = "household" | "private" | "totals";

interface GoalAccount {
  accountId: number | string;
  name: string;
  balance: number;
  ownerMemberId?: string | null;
}

export interface Goal {
  id: string | number;
  name: string;
  targetAmount: number;
  targetDate: string | null;
  currency: string;
  visibility: GoalVisibility;
  ownerMemberId?: string | null;
  accounts: GoalAccount[];
  /** Monthly contribution; a yearly one is stored as monthly / 12. */
  monthlyContribution: number;
  /** "monthly" or "yearly" as the user chose it; the stored amount is monthly. */
  cadence?: "monthly" | "yearly";
  archived?: boolean;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** Whole months from one YYYY-MM to another; positive when `to` is later. */
function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.slice(0, 7).split("-").map(Number);
  const [ty, tm] = to.slice(0, 7).split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/** The amount saved across every linked account. */
function goalSaved(goal: Pick<Goal, "accounts">): number {
  return round2(goal.accounts.reduce((sum, account) => sum + Math.max(0, account.balance), 0));
}

/** The share of the target already saved, 0..100. */
export function goalProgress(goal: Pick<Goal, "accounts" | "targetAmount">): number {
  const saved = goalSaved(goal);
  const target = positive(goal.targetAmount);
  return target > 0 ? round2(Math.min(100, (saved / target) * 100)) : 0;
}

/** The first month at the current contribution, or null when it never arrives. */
export function goalReachMonth(
  goal: Pick<Goal, "accounts" | "targetAmount" | "monthlyContribution">,
  today: string = israelToday(),
): string | null {
  const saved = goalSaved(goal);
  const gap = Math.max(0, positive(goal.targetAmount) - saved);
  if (gap === 0) return monthKey(today);
  const monthly = positive(goal.monthlyContribution);
  if (monthly <= 0) return null;
  return monthKey(addMonths(`${monthKey(today)}-01`, Math.ceil(gap / monthly)));
}

export interface SharedGoalRow {
  id: string | number;
  name: string;
  saved: number;
  target: number;
  progressPct: number;
  monthlyContribution: number;
  reach: string | null;
  /** Months late against the chosen date, 0 on time, null when the date is missing. */
  slipMonths: number | null;
  hidden: boolean;
}

/** A goal as one member may see it: a private goal disappears, a totals-only goal hides the accounts. */
export function visibleGoal(goal: Goal, viewerId: string | null): SharedGoalRow {
  const saved = goalSaved(goal);
  const reach = goalReachMonth(goal);
  const slipMonths =
    goal.targetDate && reach
      ? Math.max(0, monthsBetween(goal.targetDate.slice(0, 7), reach))
      : null;
  const hidden =
    goal.visibility === "private" && goal.ownerMemberId != null && goal.ownerMemberId !== viewerId;
  return {
    id: goal.id,
    name: goal.name,
    saved,
    target: goal.targetAmount,
    progressPct: goalProgress(goal),
    monthlyContribution: round2(positive(goal.monthlyContribution)),
    reach,
    slipMonths,
    hidden,
  };
}

/** The household list, with private goals removed for other members and a visible total. */
export function householdGoals(goals: Goal[], viewerId: string | null): SharedGoalRow[] {
  return goals
    .filter((goal) => !goal.archived)
    .map((goal) => visibleGoal(goal, viewerId))
    .filter((row) => !row.hidden)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** A yearly contribution entered by the user, kept as the monthly equivalent. */
export function yearlyToMonthly(amount: number): number {
  return round2(positive(amount) / 12);
}

/** What a monthly recurring change does to the reach month. */
export function recurringWhatIf(
  goal: Goal,
  extraMonthly: number,
  today: string = israelToday(),
): { now: string | null; after: string | null; monthsSaved: number | null } {
  const now = goalReachMonth(goal, today);
  const after = goalReachMonth(
    { ...goal, monthlyContribution: goal.monthlyContribution + positive(extraMonthly) },
    today,
  );
  return {
    now,
    after,
    monthsSaved: now && after ? Math.max(0, monthsBetween(after, now)) : null,
  };
}

/** Split a shared goal's funding across members; the shares must sum to 100. */
export function splitGoal(
  goal: Goal,
  shares: { memberId: string; sharePct: number }[],
): {
  valid: boolean;
  rows: { memberId: string; sharePct: number; monthly: number; error?: string }[];
  error?: string;
} {
  if (shares.length === 0)
    return { valid: false, rows: [], error: "at least one member is required" };
  if (
    shares.some(
      (share) => !Number.isFinite(share.sharePct) || share.sharePct < 0 || share.sharePct > 100,
    )
  )
    return { valid: false, rows: [], error: "a share must be 0..100" };
  const total = round2(shares.reduce((sum, share) => sum + share.sharePct, 0));
  const monthly = positive(goal.monthlyContribution);
  const rows = shares.map((share) => ({
    memberId: share.memberId,
    sharePct: share.sharePct,
    monthly: round2((monthly * share.sharePct) / 100),
  }));
  return total === 100
    ? { valid: true, rows }
    : { valid: false, rows, error: `shares sum to ${total}%, not 100%` };
}

/** A goal date the monthly contribution cannot meet, stated as late by so many months. */
export function goalStatus(
  row: SharedGoalRow,
): "reached" | "on_track" | "late" | "no_date" | "unreachable" {
  if (row.progressPct >= 100) return "reached";
  if (!row.reach) return "unreachable";
  if (row.slipMonths == null) return "no_date";
  return row.slipMonths === 0 ? "on_track" : "late";
}
