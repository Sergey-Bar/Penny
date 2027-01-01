import "server-only";
import { bankObligations } from "./obligations";
import { addDays } from "@/lib/balance-forecast";
import {
  getMonthlyIncomeExpenseRows,
  getIncomeBetween,
  listAccountBalancesPg,
  listOutgoingTransfersOn,
} from "@penny/db";
import { requireV3Database, v3Database } from "@/server/v3/db";
import { computeCashAhead as computeCashAheadLegacy } from "./cash-ahead-legacy";
import { loadBankInsights } from "./accounts-forecast";
import { forecastCards } from "@/server/insights/forecast";
import { getPlanPg, cashReservePg } from "@/server/insights/pg";
import { cashAhead, matchPaidBills, type CashAhead } from "@/lib/cash-ahead";
import { BANK_PROVIDERS } from "@/lib/types";
import { roundSums } from "@/lib/money";
import { israelNoon, toLocalISODate } from "@/server/lib/date-utils";

const BANKS = BANK_PROVIDERS.filter((b) => b.kind === "bank").map((b) => b.id);

async function monthlyAverages(ws: number, db: NonNullable<ReturnType<typeof requireV3Database>>) {
  const today = israelNoon();
  const to = new Date(today.getFullYear(), today.getMonth(), 0);
  const from = new Date(today.getFullYear(), today.getMonth() - 12, 1);
  const rows = await getMonthlyIncomeExpenseRows(
    db,
    String(ws),
    toLocalISODate(from),
    toLocalISODate(to),
  );
  const rounded = roundSums(rows, "income", "expenses");
  const n = rounded.length;
  return {
    monthsOfData: n,
    monthlyIncome: n ? rounded.reduce((s, r) => s + r.income, 0) / n : 0,
    monthlyExpenses: n ? rounded.reduce((s, r) => s + r.expenses, 0) / n : 0,
  };
}

/** "Left to spend until payday": synced bank balance, minus card bills due first; expected salary is not spendable yet. */
export async function computeCashAhead(ws: number, today: string): Promise<CashAhead> {
  if (!v3Database()) return computeCashAheadLegacy(ws, today);
  const db = requireV3Database();
  const billingDay = Number(process.env.CARD_BILLING_DAY) || 10;
  const [balances, { insights: i }] = await Promise.all([
    listAccountBalancesPg(db, String(ws)),
    loadBankInsights(ws, today, billingDay),
  ]);
  const bills = forecastCards({
    today,
    cards: i.cards,
    series: i.series,
    installments: i.installments,
  });
  const [active, averages, incomeSoFar, outgoingToday, bankDebits, reservedCash] =
    await Promise.all([
      getPlanPg(db, ws),
      monthlyAverages(ws, db),
      getIncomeBetween(db, String(ws), `${today.slice(0, 7)}-01`, today),
      listOutgoingTransfersOn(db, String(ws), today, BANKS),
      bankObligations(ws, i.series, today, addDays(today, 35)),
      cashReservePg(db, ws),
    ]);
  const payday = active.monthStartDay;
  const { monthlyIncome } = averages;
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
      bankDebits,
      reservedCash,
      // A card bill the bank debited today is already out of the balance, but only when the
      // outgoing transfer amount matches that bill: an unrelated transfer must not hide it.
      billPaidToday: matchPaidBills(today, billDues, outgoingToday),
    }),
  };
}
