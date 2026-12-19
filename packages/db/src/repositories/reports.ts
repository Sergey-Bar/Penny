import { monthDate, utcDay } from "@penny/core/dates";
import {
  buildPivot,
  lastMonths,
  type PivotCell,
  type PivotParent,
  type PivotRow,
} from "@penny/core/pivot";
import { overdraftCost, type OverdraftCost, type OverdraftTxn } from "@penny/core/overdraft";
import { netWorthDrivers, type DriverMonth } from "@penny/core/net-worth-drivers";
import { withWorkspace, type SqlClient } from "../client";
import { listCategoriesV3 } from "./categories";

export interface CategoryBreakdown {
  categoryId: number;
  name: string;
  color: string;
  amount: number;
  count: number;
}

export interface PivotResult {
  months: string[];
  rows: PivotRow[];
}

export interface NetWorthReport {
  history: { date: string; netWorth: number }[];
  drivers: DriverMonth[];
}

export interface OverdraftReport extends OverdraftCost {
  balance: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

async function breakdown(
  tx: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<CategoryBreakdown[]> {
  const rows = await tx.all<{
    categoryId: string;
    name: string;
    color: string;
    amount: string;
    count: string;
  }>(
    `SELECT COALESCE(t.category_id, 0)::text AS "categoryId",
            COALESCE(c.name, 'Uncategorized') AS name,
            COALESCE(c.color, '#B5B3AC') AS color,
            SUM(t.spend)::text AS amount,
            COUNT(DISTINCT t.transaction_id)::text AS count
       FROM v_spend_rows t
       LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date
      GROUP BY t.category_id, c.name, c.color
      ORDER BY SUM(t.spend) DESC`,
    [workspaceId, from, to],
  );
  return rows.map((row) => ({
    categoryId: Number(row.categoryId),
    name: row.name,
    color: row.color,
    amount: round2(Number(row.amount)),
    count: Number(row.count),
  }));
}

/** Spending by category for the last n months, rolled up under each category's group. */
export async function getPivot(
  client: SqlClient,
  workspaceId: string,
  requestedMonths: number,
  today: Date = new Date(),
): Promise<PivotResult> {
  const n = Number.isInteger(requestedMonths) ? Math.min(24, Math.max(3, requestedMonths)) : 6;
  const months = lastMonths(n, today);
  const perMonth: PivotCell[][] = await withWorkspace(client, workspaceId, async (tx) => {
    const out: PivotCell[][] = [];
    for (const month of months) {
      const [year, monthNumber] = month.split("-").map(Number);
      const rows = await breakdown(
        tx,
        workspaceId,
        `${month}-01`,
        monthDate(year, monthNumber, 31),
      );
      out.push(
        rows.map((row) => ({
          categoryId: row.categoryId,
          name: row.name,
          color: row.color,
          amount: row.amount,
        })),
      );
    }
    return out;
  });
  const categories = await listCategoriesV3(client, workspaceId);
  const byId = new Map(categories.map((category) => [category.id, category]));
  const parentOf = new Map<number, PivotParent>();
  for (const category of categories) {
    const parent = category.parentId != null ? byId.get(category.parentId) : undefined;
    if (parent)
      parentOf.set(category.id, { id: parent.id, name: parent.name, color: parent.color });
  }
  return { months, rows: buildPivot(months, perMonth, parentOf) };
}

interface HistoryPoint {
  date: string;
  netWorth: number;
}

async function netWorthHistory(tx: SqlClient, workspaceId: string): Promise<HistoryPoint[]> {
  const daily = (
    await tx.all<{ date: string; netWorth: string }>(
      'SELECT date::text AS date, net_worth::text AS "netWorth" FROM net_worth_daily WHERE workspace_id = $1 ORDER BY date',
      [workspaceId],
    )
  ).map((row) => ({ date: row.date, netWorth: Number(row.netWorth) }));
  const firstDaily = daily[0]?.date ?? "9999-12-31";
  const snapshotRows = await tx.all<{
    date: string;
    assetId: string;
    value: string;
    isLiability: boolean;
  }>(
    `SELECT s.date::text AS date, s.asset_id::text AS "assetId", s.value_ils::text AS value,
            a.is_liability AS "isLiability"
       FROM asset_snapshots s JOIN assets a ON a.id = s.asset_id
      WHERE a.workspace_id = $1 ORDER BY s.date`,
    [workspaceId],
  );
  const latest = new Map<number, number>();
  const tracked: HistoryPoint[] = [];
  for (const row of snapshotRows) {
    const value = Number(row.value);
    latest.set(Number(row.assetId), row.isLiability ? -value : value);
    const total = [...latest.values()].reduce((sum, v) => sum + v, 0);
    if (tracked.at(-1)?.date === row.date) tracked[tracked.length - 1].netWorth = total;
    else tracked.push({ date: row.date, netWorth: total });
  }
  const trackedAll = [...tracked.filter((point) => point.date < firstDaily), ...daily];
  const first = trackedAll[0]?.date ?? "9999-12-31";
  const manual = (
    await tx.all<{ date: string; netWorth: string }>(
      'SELECT date::text AS date, net_worth::text AS "netWorth" FROM net_worth_manual WHERE workspace_id = $1 AND date < $2 ORDER BY date',
      [workspaceId, first],
    )
  ).map((row) => ({ date: row.date, netWorth: Number(row.netWorth) }));
  return [...manual, ...trackedAll];
}

async function savedByMonth(
  tx: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<Record<string, number>> {
  const income = await tx.all<{ month: string; total: string }>(
    `SELECT to_char(date, 'YYYY-MM') AS month, COALESCE(SUM(cash_amount), 0)::text AS total
       FROM v_cash_rows
      WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date AND kind = 'income'
      GROUP BY to_char(date, 'YYYY-MM')`,
    [workspaceId, from, to],
  );
  const spend = await tx.all<{ month: string; total: string }>(
    `SELECT to_char(date, 'YYYY-MM') AS month, COALESCE(SUM(spend), 0)::text AS total
       FROM v_spend_rows
      WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
      GROUP BY to_char(date, 'YYYY-MM')`,
    [workspaceId, from, to],
  );
  const byMonth: Record<string, number> = {};
  for (const row of income) byMonth[row.month] = Number(row.total);
  for (const row of spend) byMonth[row.month] = (byMonth[row.month] ?? 0) - Number(row.total);
  for (const key of Object.keys(byMonth)) byMonth[key] = round2(byMonth[key]);
  return byMonth;
}

/** Net-worth history plus each month's change split into saved and market moves. */
export async function getNetWorthReport(
  client: SqlClient,
  workspaceId: string,
  today: string,
  months = 12,
): Promise<NetWorthReport> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error("[reports] today must be YYYY-MM-DD");
  const [year, month] = today.split("-").map(Number);
  const from = utcDay(new Date(Date.UTC(year, month - 1 - (months - 1), 1)));
  return withWorkspace(client, workspaceId, async (tx) => {
    const historyAll = await netWorthHistory(tx, workspaceId);
    const history = historyAll
      .filter((point) => point.date >= from && point.date <= today)
      .map((point) => ({ date: point.date, netWorth: point.netWorth }));
    const saved = await savedByMonth(tx, workspaceId, from, today);
    return { history, drivers: netWorthDrivers(history, saved).slice(-months) };
  });
}

/** Overdraft interest paid in the last twelve months and today's summed bank balance. */
export async function getOverdraft(
  client: SqlClient,
  workspaceId: string,
  today: string,
): Promise<OverdraftReport> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error("[reports] today must be YYYY-MM-DD");
  const since = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  return withWorkspace(client, workspaceId, async (tx) => {
    const txns: OverdraftTxn[] = (
      await tx.all<{ date: string; description: string; amount: string }>(
        `SELECT t.date::text AS date, t.description, t.personal_amount::text AS amount
           FROM transactions t
          WHERE t.workspace_id = $1 AND t.status = 'completed' AND t.date > $2::date
            AND t.description LIKE '%ריבית%'
            AND t.deleted_at IS NULL
            AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'`,
        [workspaceId, since],
      )
    ).map((row) => ({ date: row.date, description: row.description, amount: Number(row.amount) }));
    const balance = await tx.get<{ count: string; total: string }>(
      "SELECT COUNT(*)::text AS count, COALESCE(SUM(balance), 0)::text AS total FROM account_balances WHERE workspace_id = $1",
      [workspaceId],
    );
    return {
      ...overdraftCost(txns, today),
      balance: Number(balance?.count ?? 0) > 0 ? Number(balance?.total ?? 0) : null,
    };
  });
}
