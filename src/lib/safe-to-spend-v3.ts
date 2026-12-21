import { money } from "@penny/core/money";
import { safeToSpend } from "@penny/core/safe-to-spend";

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
}

const numberOrZero = (value: number | string): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * The one spendable number shown on Today: the net account balance after remaining budget and
 * goal commitments, using the shared core safe-to-spend rule and the days left in the month.
 */
export function safeToSpendForToday(
  summary: SafeToSpendSummaryInput,
  today: string,
): SafeToSpendView {
  const [year, month, day] = today.split("-").map(Number);
  if (!year || !month || !day) return { available: 0, perDay: 0, overspent: false };
  const daysInMonth = new Date(year, month, 0).getDate();
  const balance = summary.accounts.reduce((sum, account) => sum + numberOrZero(account.balance), 0);
  const remainingBudget = Math.max(
    0,
    numberOrZero(summary.budgetsTotal) - numberOrZero(summary.month.expense),
  );
  const remainingGoals = Math.max(
    0,
    numberOrZero(summary.goals.target) - numberOrZero(summary.goals.saved),
  );
  const cents = (value: number) => BigInt(Math.round(value * 100));
  const result = safeToSpend({
    income: money("ILS", cents(balance)),
    committed: money("ILS", cents(remainingBudget)),
    buffer: money("ILS", 0n),
    goals: money("ILS", cents(remainingGoals)),
    daysRemaining: Math.max(1, daysInMonth - day + 1),
  });
  return {
    available: Number(result.available.minor) / 100,
    perDay: Number(result.perDay.minor) / 100,
    overspent: result.overspent,
  };
}
