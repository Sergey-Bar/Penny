import { monthDay } from "./balance-forecast";

export interface CashAhead {
  accounts?: { provider: string; accountNumber: string; balance: number; updatedAt: string }[];
  /** Null when no bank account has synced a balance yet. */
  safeToSpend: number | null;
  bank: number | null;
  billsDue: number;
  bankDebitsDue?: number;
  reservedCash?: number;
  salaryExpected: number;
  /** Next payday, YYYY-MM-DD. */
  until: string;
  daysLeft: number;
}

export interface PaidBill {
  date: string;
  total: number;
}

/**
 * Today's card bills that a bank already debited, matched one-to-one by amount. A transfer of a
 * different amount (a saving transfer, another bill) must not hide today's card charge.
 */
export function matchPaidBills(
  today: string,
  bills: { date: string; total: number }[],
  outgoing: number[],
): PaidBill[] {
  const pool = outgoing.map((n) => Math.abs(n));
  const paid: PaidBill[] = [];
  for (const bill of bills) {
    if (bill.date !== today) continue;
    const i = pool.findIndex((amount) => Math.abs(amount - bill.total) < 0.01);
    if (i < 0) continue;
    pool.splice(i, 1);
    paid.push({ date: bill.date, total: bill.total });
  }
  return paid;
}

/**
 * Money free to spend until the next salary: what is in the bank, minus card bills that fall before
 * payday. Expected salary is disclosed separately and never added to available cash.
 */
export function cashAhead(input: {
  today: string;
  payday: number;
  bank: number | null;
  bills: { date: string; total: number }[];
  monthlyIncome: number;
  incomeSoFar: number;
  bankDebits?: { date: string; total: number }[];
  reservedCash?: number;
  /**
   * Bills dated today the bank already paid. `true` keeps the old "every bill today is paid" behavior;
   * an array hides only the bills whose amount matched an outgoing transfer.
   */
  billPaidToday?: boolean | PaidBill[];
}): CashAhead {
  const [y, m, d] = input.today.split("-").map(Number);
  const until = monthDay(y, d < input.payday ? m - 1 : m, input.payday);
  const daysLeft = Math.round(
    (Date.parse(`${until}T00:00:00Z`) - Date.parse(`${input.today}T00:00:00Z`)) / 86_400_000,
  );
  const paidPool = Array.isArray(input.billPaidToday) ? [...input.billPaidToday] : [];
  const paidToday = (b: { date: string; total: number }) => {
    if (input.billPaidToday === true) return true;
    if (!Array.isArray(input.billPaidToday)) return false;
    const i = paidPool.findIndex(
      (paid) => paid.date === b.date && Math.abs(paid.total - b.total) < 0.01,
    );
    if (i < 0) return false;
    paidPool.splice(i, 1);
    return true;
  };
  const due = (b: { date: string; total: number }) =>
    b.date >= input.today && b.date <= until && !(b.date === input.today && paidToday(b));
  const billsDue = input.bills.filter(due).reduce((s, b) => s + b.total, 0);
  // Salary still to come before the period ends: only when payday is later this month and it has not landed.
  const salaryExpected =
    d < input.payday && input.incomeSoFar < input.monthlyIncome * 0.5 ? input.monthlyIncome : 0;
  const bankDebitsDue = (input.bankDebits ?? [])
    .filter((b) => b.date >= input.today && b.date <= until)
    .reduce((sum, b) => sum + b.total, 0);
  const reservedCash = Math.max(0, input.reservedCash ?? 0);
  return {
    bankDebitsDue,
    reservedCash,
    safeToSpend: input.bank == null ? null : input.bank - billsDue - bankDebitsDue - reservedCash,
    bank: input.bank,
    billsDue,
    salaryExpected,
    until,
    daysLeft,
  };
}
