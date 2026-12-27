import "server-only";
import { bankObligationsLegacy } from "./obligations-legacy";
import { addDays } from "@/lib/balance-forecast";
import { cashReserve } from "../db/queries/financial-control";

import { getDb } from "../db";
import { loadInsightsLegacy } from "./data-legacy";
import { forecastCards } from "./forecast";
import { listAccountBalances } from "../db/queries/assets";
import { getMonthlyAverages } from "../db/queries/fi";
import { getPlan } from "../db/queries/plan";
import { cashAhead, matchPaidBills, type CashAhead } from "@/lib/cash-ahead";
import { BANK_PROVIDERS } from "@/lib/types";

const BANKS = BANK_PROVIDERS.filter((b) => b.kind === "bank").map((b) => b.id);

export function computeCashAheadLegacy(ws: number, today: string): CashAhead {
  const balances = listAccountBalances(ws);
  const billingDay = Number(process.env.CARD_BILLING_DAY) || 10;
  const i = loadInsightsLegacy(ws, today, billingDay);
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
      bankDebits: bankObligationsLegacy(ws, i.series, today, addDays(today, 35)),
      reservedCash: cashReserve(ws),
      billPaidToday: matchPaidBills(today, billDues, outgoingToday),
    }),
  };
}
