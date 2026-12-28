import "server-only";

import {
  getLatestSettlementRate,
  listInsightRows,
  listInsightStateRows,
  listManualRecurringForInsights,
  listPendingInsightRows,
} from "@penny/db";
import { isCardProvider } from "../lib/card-providers";
import { requireV3Database } from "@/server/v3/db";
import type { InsightState } from "@/lib/insight-lifecycle";
import { buildInsightsFromData, type InsightRow, type Insights } from "./data-build";
import { buildManualSeries, type AttachedTxn, type ManualItem } from "./manual-recurring";
import type { Cadence } from "./recurring";

export type { Insights } from "./data-build";

export async function loadInsights(
  workspaceId: number,
  today: string,
  fallbackBillingDay = 10,
  excludeAccounts: string[] = [],
): Promise<Insights> {
  const db = requireV3Database();
  const ws = String(workspaceId);
  const [rawRows, pendingRows, manualRows, stateRows] = await Promise.all([
    listInsightRows(db, ws, excludeAccounts),
    listPendingInsightRows(db, ws, excludeAccounts),
    listManualRecurringForInsights(db, ws),
    listInsightStateRows(db, ws),
  ]);
  const rows: InsightRow[] = rawRows;

  const rates = new Map<string, number | undefined>([["ILS", 1]]);
  const pendingByAccount = new Map<string, number>();
  for (const row of pendingRows) {
    if (!isCardProvider(row.provider)) continue;
    if (!rates.has(row.currency)) {
      rates.set(row.currency, await getLatestSettlementRate(db, ws, row.currency));
    }
    const rate = rates.get(row.currency);
    if (rate === undefined) continue;
    const charge = Math.round(-row.amount * rate * 100) / 100;
    pendingByAccount.set(row.account, (pendingByAccount.get(row.account) ?? 0) + charge);
  }

  const { manualSeries, ownedTransactions } = manualSeriesFromRows(manualRows);
  const insightState = new Map<string, InsightState>(
    stateRows.map((row) => [
      row.key,
      { status: row.status as InsightState["status"], snoozedUntil: row.snoozedUntil },
    ]),
  );

  return buildInsightsFromData({
    workspaceId,
    today,
    fallbackBillingDay,
    excludeAccounts,
    rows,
    pendingByAccount,
    manualSeries,
    ownedTransactions,
    insightState,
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
