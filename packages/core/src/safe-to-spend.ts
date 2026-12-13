import { money, subMoney, type Money } from "./money";

export interface SafeToSpendInput {
  income: Money;
  committed: Money;
  buffer: Money;
  goals: Money;
  daysRemaining: number;
}

export interface SafeToSpendResult {
  available: Money;
  perDay: Money;
  overspent: boolean;
}

/**
 * The one spendable-cash rule. Commitments, a cash buffer and goal contributions are protected
 * before anything is called "safe to spend"; a negative result is zero and flagged, never hidden.
 */
export function safeToSpend(input: SafeToSpendInput): SafeToSpendResult {
  if (!Number.isInteger(input.daysRemaining) || input.daysRemaining < 1) {
    throw new Error("daysRemaining must be a positive integer");
  }
  const afterCommitments = subMoney(input.income, input.committed);
  const afterBuffer = subMoney(afterCommitments, input.buffer);
  const afterGoals = subMoney(afterBuffer, input.goals);
  const overspent = afterGoals.minor < 0n;
  const available = overspent ? money(afterGoals.currency, 0n) : afterGoals;
  const perDay = money(available.currency, available.minor / BigInt(input.daysRemaining));
  return { available, perDay, overspent };
}
