import "server-only";
import { bankObligations } from "./obligations-legacy";
import { addDays } from "@/lib/balance-forecast";
import { cashReserve } from "@/server/db/queries/financial-control-legacy";

import { getDb } from "@/server/db";
import { loadBankInsights } from "./accounts-forecast-legacy";
import { forecastCards } from "@/server/insights/forecast";
import { listAccountBalances } from "@/server/db/queries/assets";
import { getMonthlyAverages } from "@/server/db/queries/fi-legacy";
import { getPlan } from "@/server/db/queries/plan";
import { cashAhead, matchPaidBills, type CashAhead } from "@/lib/cash-ahead";
import { BANK_PROVIDERS } from "@/lib/types";

const BANKS = BANK_PROVIDERS.filter((b) => b.kind === "bank").map((b) => b.id);

/** "Left to spend until payday": synced bank balance, minus card bills due first; expected salary is not spendable yet. */
export function computeCashAhead(ws: number, today: string): CashAhead {
  const balances = listAccountBalances(ws);
  const { insights: i } = loadBankInsights(ws, today, Number(process.env.CARD_BILLING_DAY) || 10);
  const bills = forecastCards({
    today,
    cards: i.cards,
    series: i.series,
    installments: i.installments,
  });
  const payday = getPlan(ws).monthStartDay;
  const { monthlyIncome } = getMonthlyAverages(ws);
  const monthStart = `${today.slice(0, 7)}-01`;
  const incomeSoFar = (
    getDb()
      .prepare(
        `SELECT COALESCE(SUM(personal_amount), 0) as total FROM v_income_rows
       WHERE workspace_id = ? AND date >= ? AND date <= ?`,
      )
      .get(ws, monthStart, today) as { total: number }
  ).total;
  /* v8 ignore start -- the DB query is exercised end-to-end in tests/cash-ahead */
  const outgoingToday = (
    getDb()
      .prepare(
        `SELECT ABS(charged_amount) as amount FROM transactions
       WHERE workspace_id = ? AND date = ? AND kind = 'transfer' AND charged_amount < 0
         AND deleted_at IS NULL
         AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'
         AND provider IN (${BANKS.map(() => "?").join(",")})`,
      )
      .all(ws, today, ...BANKS) as { amount: number }[]
  ).map((r) => r.amount);
  /* v8 ignore stop */
  const billDues = bills.map((b) => ({ date: b.date, total: b.total }));

  return {
    accounts: balances.map((b) => ({ ...b, accountNumber: b.accountNumber.slice(-4) })),
    ...cashAhead({
      today,
      payday,
      bank: balances.length ? balances.reduce((s, b) => s + b.balance, 0) : null,
      bills: billDues,
      monthlyIncome,
      incomeSoFar,
      bankDebits: bankObligations(ws, i.series, today, addDays(today, 35)),
      reservedCash: cashReserve(ws),
      // A card bill the bank debited today is already out of the balance, but only when the
      // outgoing transfer amount matches that bill: an unrelated transfer must not hide it.
      billPaidToday: matchPaidBills(today, billDues, outgoingToday),
    }),
  };
}
