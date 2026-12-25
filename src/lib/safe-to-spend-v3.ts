import { money } from "@penny/core/money";
import { safeToSpend } from "@penny/core/safe-to-spend";
import { finiteOrZero } from "./finite";

export interface SafeToSpendSummaryInput {
  accounts: { balance: number | string }[];
  month: { expense: number | string };
  budgetsTotal: number | string;
  goals: { saved: number | string; target: number | string };
}

export interface SafeToSpendView {
  available: number;
  perDay: number;
  overspent: boolean;
  /** The parts the "why?" breakdown shows, in ILS. */
  balance: number;
  committed: number;
  goals: number;
  buffer: number;
  daysRemaining: number;
  daysInMonth: number;
}

const numberOrZero = (value: number | string): number => {
  const parsed = Number(value);
  return finiteOrZero(parsed);
};

const emptyView: SafeToSpendView = {
  available: 0,
  perDay: 0,
  overspent: false,
  balance: 0,
  committed: 0,
  goals: 0,
  buffer: 0,
  daysRemaining: 0,
  daysInMonth: 0,
};

/**
 * The one spendable number shown on Today: the net account balance after remaining budget and
 * goal commitments, using the shared core safe-to-spend rule and the days left in the month.
 * The breakdown is returned with the number so the "why?" panel never recomputes it differently.
 */
export function safeToSpendForToday(
  summary: SafeToSpendSummaryInput,
  today: string,
): SafeToSpendView {
  const [year, month, day] = today.split("-").map(Number);
  if (!year || !month || !day) return emptyView;
  const daysInMonth = new Date(year, month, 0).getDate();
  if (!Number.isFinite(daysInMonth) || daysInMonth < 1) return emptyView;
  const balance = summary.accounts.reduce((sum, account) => sum + numberOrZero(account.balance), 0);
  const remainingBudget = Math.max(
    0,
    numberOrZero(summary.budgetsTotal) - numberOrZero(summary.month.expense),
  );
  const remainingGoals = Math.max(
    0,
    numberOrZero(summary.goals.target) - numberOrZero(summary.goals.saved),
  );
  const daysRemaining = Math.max(1, daysInMonth - day + 1);
  const cents = (value: number) => BigInt(Math.round(value * 100));
  const result = safeToSpend({
    income: money("ILS", cents(balance)),
    committed: money("ILS", cents(remainingBudget)),
    buffer: money("ILS", 0n),
    goals: money("ILS", cents(remainingGoals)),
    daysRemaining,
  });
  return {
    available: Number(result.available.minor) / 100,
    perDay: Number(result.perDay.minor) / 100,
    overspent: result.overspent,
    balance: finiteOrZero(balance),
    committed: remainingBudget,
    goals: remainingGoals,
    buffer: 0,
    daysRemaining,
    daysInMonth,
  };
}
