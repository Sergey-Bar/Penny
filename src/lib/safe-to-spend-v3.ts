import { isISODate } from "@penny/core/dates";
import {
  moneyFromDecimal,
  subMoney,
  sumMoney,
  toDecimalString,
  zeroMoney,
} from "@penny/core/money";
import { safeToSpend } from "@penny/core/safe-to-spend";

export interface SafeToSpendSummaryInput {
  accounts: { balance: number | string; currency?: string | null }[];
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

function ils(value: number | string) {
  // PostgreSQL can pad decimal places beyond the currency's scale.
  return moneyFromDecimal(
    String(value)
      .trim()
      .replace(/(\.\d{2})0+$/, "$1"),
    "ILS",
  );
}

function remaining(target: number | string, covered: number | string) {
  const difference = subMoney(ils(target), ils(covered));
  return difference.minor > 0n ? difference : zeroMoney("ILS");
}

/**
 * Budgets and goals are in ILS. Without a dated conversion, omitting a foreign
 * liability can overstate spendable cash just as adding a foreign asset can.
 */
export function safeToSpendForToday(
  summary: SafeToSpendSummaryInput,
  today: string,
): SafeToSpendView | null {
  if (!isISODate(today) || !summary.accounts.length) return null;
  if (summary.accounts.some(({ currency }) => currency?.trim().toUpperCase() !== "ILS")) {
    return null;
  }

  const [year, month, day] = today.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const daysRemaining = daysInMonth - day + 1;
  try {
    const balance = sumMoney(summary.accounts.map((account) => ils(account.balance)));
    const committed = remaining(summary.budgetsTotal, summary.month.expense);
    const goals = remaining(summary.goals.target, summary.goals.saved);
    const result = safeToSpend({
      income: balance,
      committed,
      buffer: zeroMoney("ILS"),
      goals,
      daysRemaining,
    });
    return {
      available: Number(toDecimalString(result.available)),
      perDay: Number(toDecimalString(result.perDay)),
      overspent: result.overspent,
      balance: Number(toDecimalString(balance)),
      committed: Number(toDecimalString(committed)),
      goals: Number(toDecimalString(goals)),
      buffer: 0,
      daysRemaining,
      daysInMonth,
    };
  } catch {
    // An invalid amount must not silently reduce a commitment or liability to zero.
    return null;
  }
}
