import "server-only";

import { getDb } from "../db/index";
import { israelDay } from "../lib/date-utils";
import { isCardProvider } from "../lib/card-providers";
import { createManualRecurring } from "./manual-recurring";
import { buildManualSeries, type AttachedTxn, type ManualItem } from "./manual-recurring";
import { listInsightState } from "../db/queries/insight-state";
import type { Cadence } from "./recurring";
import type { InsightState } from "@/lib/insight-lifecycle";
import { buildInsightsFromData, type InsightRow, type Insights } from "./data-build";

function excludeClause(column: string, accounts: string[]) {
  return accounts.length
    ? { sql: ` AND ${column} NOT IN (${accounts.map(() => "?").join(",")})`, params: accounts }
    : { sql: "", params: [] as string[] };
}

function loadRows(workspaceId: number, excludeAccounts: string[] = []): InsightRow[] {
  const excluded = excludeClause("t.account_number", excludeAccounts);
  return (
    getDb()
      .prepare(
        `SELECT t.id, t.description, t.charged_amount as amount, t.personal_amount as personal,
              COALESCE(t.charged_currency, t.original_currency) as currency,
              t.date as date, t.processed_date as billingDate,
              t.account_number as account, t.installment_number as num, t.installment_total as total,
              c.name as category, t.provider as provider
       FROM transactions t LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.workspace_id = ? AND t.status = 'completed' AND t.kind = 'expense' AND t.is_excluded = 0
         AND t.deleted_at IS NULL
         AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'${excluded.sql}`,
      )
      .all(workspaceId, ...excluded.params)
      // Synced dates are stored as Israeli days (migration 073); israelDay is a no-op on those and still converts any
      // instant-style date from an older import path.
      .map((r) => {
        const row = r as InsightRow;
        return { ...row, date: israelDay(row.date), billingDate: israelDay(row.billingDate) };
      })
  );
}

function loadPendingByAccount(
  workspaceId: number,
  excludeAccounts: string[] = [],
): Map<string, number> {
  const excluded = excludeClause("account_number", excludeAccounts);
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT account_number as account, charged_amount as amount, provider,
              UPPER(COALESCE(charged_currency, original_currency, 'ILS')) as currency
       FROM transactions
       WHERE workspace_id = ? AND status = 'pending' AND kind = 'expense' AND is_excluded = 0
         AND deleted_at IS NULL${excluded.sql}`,
    )
    .all(workspaceId, ...excluded.params) as {
    account: string;
    amount: number;
    provider: string;
    currency: string;
  }[];
  const latestRate = db.prepare(
    `SELECT ABS(charged_amount * 1.0 / original_amount) as rate FROM transactions
     WHERE workspace_id = ? AND status = 'completed' AND deleted_at IS NULL
       AND UPPER(original_currency) = ? AND UPPER(charged_currency) = 'ILS'
       AND original_amount <> 0 AND charged_amount <> 0
     ORDER BY date DESC, id DESC LIMIT 1`,
  );
  const rates = new Map<string, number | undefined>([["ILS", 1]]);
  const byAccount = new Map<string, number>();
  for (const r of rows) {
    if (!isCardProvider(r.provider)) continue;
    if (!rates.has(r.currency))
      rates.set(
        r.currency,
        (latestRate.get(workspaceId, r.currency) as { rate: number } | undefined)?.rate,
      );
    const rate = rates.get(r.currency);
    if (rate === undefined) continue;
    const charge = Math.round(-r.amount * rate * 100) / 100;
    byAccount.set(r.account, (byAccount.get(r.account) ?? 0) + charge);
  }
  return byAccount;
}

export function loadInsightsLegacy(
  workspaceId: number,
  today: string,
  fallbackBillingDay = 10,
  excludeAccounts: string[] = [],
): Insights {
  const rows = loadRows(workspaceId, excludeAccounts);
  const manual = createManualRecurring(getDb(), workspaceId).forInsights();
  return buildInsightsFromData({
    workspaceId,
    today,
    fallbackBillingDay,
    excludeAccounts,
    rows,
    pendingByAccount: loadPendingByAccount(workspaceId, excludeAccounts),
    manualSeries: manual.series,
    ownedTransactions: manual.owned,
    insightState: listInsightState(workspaceId) as Map<string, InsightState>,
  });
}

export function manualSeriesFromRows(
  rows: Awaited<ReturnType<typeof import("@penny/db").listManualRecurringForInsights>>,
): { manualSeries: ReturnType<typeof buildManualSeries>[]; ownedTransactions: Set<number> } {
  const owned = new Set<number>();
  const manualSeries = rows.map((row) => {
    const item: ManualItem = {
      id: row.id,
      name: row.name,
      account: row.account,
      currency: row.currency,
      cadence: row.cadence as Cadence,
      amount: row.amount,
      dayOfMonth: row.dayOfMonth,
      startDate: row.startDate,
    };
    const attached: AttachedTxn[] = row.transactions.map((txn) => ({
      id: txn.id,
      date: txn.date,
      amount: txn.amount,
      description: txn.description,
    }));
    attached.forEach((txn) => owned.add(txn.id));
    return buildManualSeries(item, attached);
  });
  return { manualSeries, ownedTransactions: owned };
}
