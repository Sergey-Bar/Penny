import "server-only";

import { getDb } from "@/server/db";
import { utcDay } from "@/lib/dates";
import { netWorthHistory } from "@/server/db/queries/assets";
import { netWorthDrivers, type DriverMonth } from "@/lib/net-worth-drivers";

/** Income minus expense per month, from the same views the app totals use. */
function savedByMonth(workspaceId: number, from: string, to: string): Record<string, number> {
  const income = getDb()
    .prepare(
      `SELECT substr(date, 1, 7) AS month, COALESCE(SUM(cash_amount), 0) AS total
       FROM v_cash_rows WHERE workspace_id = ? AND date >= ? AND date <= ? AND kind = 'income'
       GROUP BY month`,
    )
    .all(workspaceId, from, to) as { month: string; total: number }[];
  const spend = getDb()
    .prepare(
      `SELECT substr(date, 1, 7) AS month, COALESCE(SUM(spend), 0) AS total
       FROM v_spend_rows WHERE workspace_id = ? AND date >= ? AND date <= ? GROUP BY month`,
    )
    .all(workspaceId, from, to) as { month: string; total: number }[];
  const byMonth: Record<string, number> = {};
  for (const row of income) byMonth[row.month] = row.total;
  for (const row of spend) byMonth[row.month] = (byMonth[row.month] ?? 0) - row.total;
  for (const key of Object.keys(byMonth)) byMonth[key] = Math.round(byMonth[key] * 100) / 100;
  return byMonth;
}

export interface NetWorthReport {
  history: { date: string; netWorth: number }[];
  drivers: DriverMonth[];
}

export function netWorthReport(workspaceId: number, today: string, months = 12): NetWorthReport {
  const [year, month] = today.split("-").map(Number);
  const from = utcDay(new Date(Date.UTC(year, month - 1 - (months - 1), 1)));
  // `months` bounds the report window; an old snapshot from before it must not leak into the chart.
  const history = netWorthHistory(workspaceId)
    .filter(({ date }) => date >= from && date <= today)
    .map(({ date, netWorth }) => ({ date, netWorth }));
  return {
    history,
    drivers: netWorthDrivers(history, savedByMonth(workspaceId, from, today)).slice(-months),
  };
}
