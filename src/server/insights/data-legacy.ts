import "server-only";

import type { SqlClient, SqlValue } from "@penny/db";
import { israelDay } from "../lib/date-utils";
import { isCardProvider } from "../lib/card-providers";
import { buildManualSeries, type AttachedTxn, type ManualItem } from "./manual-recurring";
import type { Cadence } from "./recurring";
import type { InsightState } from "@/lib/insight-lifecycle";
import { buildInsightsFromData, type InsightRow, type Insights } from "./data-build";

async function insightStateOf(
  client: SqlClient,
  workspaceId: number,
): Promise<Map<string, InsightState>> {
  const rows = await client.all<{ key: string; status: InsightState["status"]; snoozedUntil: string | null }>(
    `SELECT key, status, snoozed_until AS snoozedUntil FROM insight_state WHERE workspace_id = $1`,
    [workspaceId],
  );
  return new Map(
    rows.map((row) => [
      row.key,
      { status: row.status, snoozedUntil: row.snoozedUntil } satisfies InsightState,
    ]),
  );
}

/**
 * ` AND <column> NOT IN (...)` plus its params, with PostgreSQL `$n` placeholders numbered
 * from `start`; empty when there are no accounts to exclude.
 */
function excludeClause(column: string, accounts: string[], start: number) {
  return accounts.length
    ? {
        sql: ` AND ${column} NOT IN (${accounts.map((_, i) => `$${start + i}`).join(",")})`,
        params: accounts,
      }
    : { sql: "", params: [] as string[] };
}

async function loadRows(
  client: SqlClient,
  workspaceId: number,
  excludeAccounts: string[] = [],
): Promise<InsightRow[]> {
  const excluded = excludeClause("t.account_number", excludeAccounts, 2);
  const rows = await client.all<InsightRow>(
    `SELECT t.id, t.description, t.charged_amount as amount, t.personal_amount as personal,
          COALESCE(t.charged_currency, t.original_currency) as currency,
          t.date as date, t.processed_date as billingDate,
          t.account_number as account, t.installment_number as num, t.installment_total as total,
          c.name as category, t.provider as provider
     FROM transactions t LEFT JOIN categories c ON t.category_id = c.id
     WHERE t.workspace_id = $1 AND t.status = 'completed' AND t.kind = 'expense' AND t.is_excluded = 0
       AND t.deleted_at IS NULL
       AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'${excluded.sql}`,
    [workspaceId, ...excluded.params] as SqlValue[],
  );
  // Synced dates are stored as Israeli days (migration 073); israelDay is a no-op on those and
  // still converts any instant-style date from an older import path.
  return rows.map((row) => ({
    ...row,
    date: israelDay(row.date),
    billingDate: israelDay(row.billingDate),
  }));
}

async function loadPendingByAccount(
  client: SqlClient,
  workspaceId: number,
  excludeAccounts: string[] = [],
): Promise<Map<string, number>> {
  const excluded = excludeClause("account_number", excludeAccounts, 2);
  const rows = await client.all<{
    account: string;
    amount: number;
    provider: string;
    currency: string;
  }>(
    `SELECT account_number as account, charged_amount as amount, provider,
            UPPER(COALESCE(charged_currency, original_currency, 'ILS')) as currency
     FROM transactions
     WHERE workspace_id = $1 AND status = 'pending' AND kind = 'expense' AND is_excluded = 0
       AND deleted_at IS NULL${excluded.sql}`,
    [workspaceId, ...excluded.params] as SqlValue[],
  );
  const rates = new Map<string, number | undefined>([["ILS", 1]]);
  const byAccount = new Map<string, number>();
  for (const r of rows) {
    if (!isCardProvider(r.provider)) continue;
    if (!rates.has(r.currency)) {
      const latest = await client.get<{ rate: number }>(
        `SELECT ABS(charged_amount * 1.0 / original_amount) as rate FROM transactions
         WHERE workspace_id = $1 AND status = 'completed' AND deleted_at IS NULL
           AND UPPER(original_currency) = $2 AND UPPER(charged_currency) = 'ILS'
           AND original_amount <> 0 AND charged_amount <> 0
         ORDER BY date DESC, id DESC LIMIT 1`,
        [workspaceId, r.currency],
      );
      rates.set(r.currency, latest?.rate);
    }
    const rate = rates.get(r.currency);
    if (rate === undefined) continue;
    const charge = Math.round(-r.amount * rate * 100) / 100;
    byAccount.set(r.account, (byAccount.get(r.account) ?? 0) + charge);
  }
  return byAccount;
}

export async function loadInsightsLegacy(
  client: SqlClient,
  workspaceId: number,
  today: string,
  fallbackBillingDay = 10,
  excludeAccounts: string[] = [],
): Promise<Insights> {
  const rows = await loadRows(client, workspaceId, excludeAccounts);
  const { manualSeries, ownedTransactions } = await manualRecurringForInsights(client, workspaceId);
  return buildInsightsFromData({
    workspaceId,
    today,
    fallbackBillingDay,
    excludeAccounts,
    rows,
    pendingByAccount: await loadPendingByAccount(client, workspaceId, excludeAccounts),
    manualSeries,
    ownedTransactions,
    insightState: (await insightStateOf(client, workspaceId)) as Map<string, InsightState>,
  });
}

/**
 * Manual recurring series and the transaction ids they own, read through the client. This is
 * the SqlClient replacement for `createManualRecurring(db, ws).forInsights()`, whose
 * better-sqlite3 engine module stays with the legacy path.
 */
export async function manualRecurringForInsights(
  client: SqlClient,
  workspaceId: number,
): Promise<{ manualSeries: ReturnType<typeof buildManualSeries>[]; ownedTransactions: Set<number> }> {
  const items = await client.all<{
    id: number;
    name: string;
    account: string;
    currency: string;
    cadence: string;
    amount: number | null;
    dayOfMonth: number | null;
    startDate: string;
  }>(
    `SELECT id, name, account, currency, cadence, amount, day_of_month AS dayOfMonth,
            start_date AS startDate
     FROM manual_recurring WHERE workspace_id = $1 AND deleted_at IS NULL ORDER BY name`,
    [workspaceId],
  );
  const owned = new Set<number>();
  const manualSeries = [] as ReturnType<typeof buildManualSeries>[];
  for (const row of items) {
    const txns = await client.all<AttachedTxn>(
      `SELECT t.id, substr(t.date,1,10) AS date, t.charged_amount AS amount, t.description
       FROM manual_recurring_txns m JOIN transactions t ON t.id = m.transaction_id
       WHERE m.series_id = $1 AND t.workspace_id = $2 AND t.is_excluded = 0 ORDER BY t.date DESC`,
      [row.id, workspaceId],
    );
    txns.forEach((t) => owned.add(t.id));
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
    manualSeries.push(buildManualSeries(item, txns));
  }
  return { manualSeries, ownedTransactions: owned };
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
