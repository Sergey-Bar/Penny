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
const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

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
    categoryId: toNumber(row.categoryId),
    name: row.name,
    color: row.color,
    amount: round2(toNumber(row.amount)),
    count: toNumber(row.count),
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
  ).map((row) => ({ date: row.date, netWorth: toNumber(row.netWorth) }));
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
    const value = toNumber(row.value);
    latest.set(toNumber(row.assetId), row.isLiability ? -value : value);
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
  ).map((row) => ({ date: row.date, netWorth: toNumber(row.netWorth) }));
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
  for (const row of income) byMonth[row.month] = toNumber(row.total);
  for (const row of spend) byMonth[row.month] = (byMonth[row.month] ?? 0) - toNumber(row.total);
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
    ).map((row) => ({
      date: row.date,
      description: row.description,
      amount: toNumber(row.amount),
    }));
    const balance = await tx.get<{ count: string; total: string }>(
      "SELECT COUNT(*)::text AS count, COALESCE(SUM(balance), 0)::text AS total FROM account_balances WHERE workspace_id = $1",
      [workspaceId],
    );
    return {
      ...overdraftCost(txns, today),
      balance:
        toNumber(balance?.count ?? 0) > 0 ? toNumber(balance?.total ?? 0) : null,
    };
  });
}

export interface ReportCashflowRow {
  kind: string;
  flowType: string | null;
  count: number;
  total: number;
}

/** Completed, non-excluded transactions grouped by kind and flow type for the report pack. */
export async function getReportCashflow(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<ReportCashflowRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      kind: string;
      flowType: string | null;
      count: string;
      total: string | null;
    }>(
      `SELECT kind, flow_type AS "flowType", COUNT(*)::text AS count,
              COALESCE(SUM(charged_amount), 0)::text AS total
         FROM transactions
        WHERE workspace_id = $1 AND status = 'completed' AND NOT is_excluded
          AND deleted_at IS NULL AND date >= $2::date AND date <= $3::date
        GROUP BY kind, flow_type
        ORDER BY kind, flow_type`,
      [workspaceId, from, to],
    );
    return rows.map((row) => ({
      kind: row.kind,
      flowType: row.flowType,
      count: toNumber(row.count),
      total: toNumber(row.total ?? 0),
    }));
  });
}

export interface ReportBudgetRow {
  category: string;
  planned: number;
  spent: number;
}

/** Expense categories with their budget and period spending for the report pack. */
export async function getReportBudgetRows(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<ReportBudgetRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ category: string; planned: string; spent: string }>(
      `SELECT c.name AS category, COALESCE(b.monthly_amount, 0)::text AS planned,
              COALESCE((SELECT SUM(t.charged_amount) FROM transactions t
                         WHERE t.workspace_id = c.workspace_id AND t.category_id = c.id
                           AND NOT t.is_excluded AND t.deleted_at IS NULL AND t.kind = 'expense'
                           AND t.date >= $1::date AND t.date <= $2::date), 0)::text AS spent
         FROM categories c
         LEFT JOIN budgets b ON b.category_id = c.id AND b.workspace_id = c.workspace_id
        WHERE c.workspace_id = $3 AND c.kind = 'expense'
        ORDER BY c.name`,
      [from, to, workspaceId],
    );
    return rows.map((row) => ({
      category: row.category,
      planned: toNumber(row.planned),
      spent: toNumber(row.spent),
    }));
  });
}

export interface ReportNetWorthPoint {
  date: string;
  netWorth: number;
}

/** Net-worth history clipped to the report window. */
export async function getReportNetWorthHistory(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<ReportNetWorthPoint[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const history = await netWorthHistory(tx, workspaceId);
    return history
      .filter((point) => point.date >= from && point.date <= to)
      .map((point) => ({ date: point.date, netWorth: point.netWorth }));
  });
}

export interface ReportAssetsByTypeRow {
  type: string;
  count: number;
  value: number;
}

/** Assets grouped by type with their summed manual value. */
export async function getReportAssetsByType(
  client: SqlClient,
  workspaceId: string,
): Promise<ReportAssetsByTypeRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ type: string; count: string; value: string }>(
      `SELECT type, COUNT(*)::text AS count,
              COALESCE(SUM(COALESCE(manual_value, 0)), 0)::text AS value
         FROM assets
        WHERE workspace_id = $1
        GROUP BY type
        ORDER BY type`,
      [workspaceId],
    );
    return rows.map((row) => ({
      type: row.type,
      count: toNumber(row.count),
      value: toNumber(row.value),
    }));
  });
}

export interface ReportPensionRow {
  label: string;
  provider: string;
  value: number;
  currency: string;
}

/** Pension assets for the report pack's pension section. */
export async function getReportPensionAssets(
  client: SqlClient,
  workspaceId: string,
): Promise<ReportPensionRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      label: string;
      provider: string;
      value: string | null;
      currency: string;
    }>(
      `SELECT name AS label, '' AS provider, manual_value::text AS value, currency
         FROM assets
        WHERE workspace_id = $1 AND type = 'pension'
        ORDER BY name`,
      [workspaceId],
    );
    return rows.map((row) => ({
      label: row.label,
      provider: row.provider,
      value: toNumber(row.value ?? 0),
      currency: row.currency,
    }));
  });
}

export interface ReportGoalRow {
  name: string;
  target: number;
  saved: number;
  targetDate: string;
}

/** Goals with their saved amount including linked transfer contributions. */
export async function getReportGoals(
  client: SqlClient,
  workspaceId: string,
): Promise<ReportGoalRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      name: string;
      target: string;
      saved: string | null;
      targetDate: string;
    }>(
      `SELECT g.name, g.target_amount::text AS target,
              (g.saved_amount + COALESCE((SELECT SUM(l.contribution) FROM goal_links l
                 JOIN transactions t ON t.id = l.transaction_id
                WHERE l.goal_id = g.id AND NOT t.is_excluded AND t.deleted_at IS NULL
                  AND t.kind = 'transfer' AND t.status = 'completed'), 0))::text AS saved,
              g.target_date::date::text AS "targetDate"
         FROM goals g
        WHERE g.workspace_id = $1
        ORDER BY g.target_date`,
      [workspaceId],
    );
    return rows.map((row) => ({
      name: row.name,
      target: toNumber(row.target),
      saved: round2(toNumber(row.saved ?? 0)),
      targetDate: row.targetDate,
    }));
  });
}

export interface ReportInsuranceRow {
  name: string;
  kind: string;
  provider: string | null;
  monthlyPremium: number;
}

/** Insurance policies for the report pack's insurance section. */
export async function getReportInsurancePolicies(
  client: SqlClient,
  workspaceId: string,
): Promise<ReportInsuranceRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      name: string;
      kind: string;
      provider: string | null;
      monthlyPremium: string;
    }>(
      `SELECT name, kind, provider, monthly_premium::text AS "monthlyPremium"
         FROM insurance_policies
        WHERE workspace_id = $1
        ORDER BY renewal_month IS NULL, renewal_month, kind, name`,
      [workspaceId],
    );
    return rows.map((row) => ({
      name: row.name,
      kind: row.kind,
      provider: row.provider,
      monthlyPremium: toNumber(row.monthlyPremium),
    }));
  });
}

export interface CashflowHealthMonth {
  income: number;
  expenses: number;
}

export interface CashflowHealthStats {
  overdraftMonths: number;
  installmentAmount: number | null;
  installmentTotal: number | null;
  newLoans: number;
  lateFees: number;
  months: CashflowHealthMonth[];
}

/** Transaction facts behind the cash-flow health signs. */
export async function getCashflowHealthStats(
  client: SqlClient,
  workspaceId: string,
  today: string,
): Promise<CashflowHealthStats> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error("[reports] today must be YYYY-MM-DD");
  return withWorkspace(client, workspaceId, async (tx) => {
    const base = `workspace_id = $1 AND status = 'completed' AND NOT is_excluded
      AND deleted_at IS NULL
      AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'`;
    // shortcut: signs are spotted by Hebrew/English description words; upgrade if banks expose a fee or loan type.
    const overdraft = await tx.get<{ n: number }>(
      `SELECT COUNT(DISTINCT to_char(date, 'YYYY-MM'))::int AS n
         FROM transactions
        WHERE ${base} AND date >= ($2::date - INTERVAL '3 months')::date
          AND kind = 'expense'
          AND (description LIKE '%ריבית חובה%' OR description LIKE '%ריבית על יתרת חובה%'
            OR description LIKE '%משיכת יתר%' OR description LIKE '%overdraft%')`,
      [workspaceId, today],
    );
    const installment = await tx.get<{ inst: string | null; total: string | null }>(
      `SELECT SUM(CASE WHEN type = 'installments' THEN -personal_amount END)::text AS inst,
              SUM(-personal_amount)::text AS total
         FROM transactions
        WHERE ${base} AND date >= ($2::date - INTERVAL '90 days')::date
          AND kind = 'expense'`,
      [workspaceId, today],
    );
    const loans = await tx.get<{ n: number }>(
      `SELECT COUNT(*)::int AS n
         FROM transactions
        WHERE ${base} AND date >= ($2::date - INTERVAL '6 months')::date
          AND kind IN ('income', 'transfer') AND charged_amount > 0
          AND (description LIKE '%הלוואה%' OR description LIKE '%loan%')`,
      [workspaceId, today],
    );
    const late = await tx.get<{ n: number }>(
      `SELECT COUNT(*)::int AS n
         FROM transactions
        WHERE ${base} AND date >= ($2::date - INTERVAL '6 months')::date
          AND kind = 'expense'
          AND (description LIKE '%פיגור%' OR description LIKE '%החזרת חיוב%'
            OR description LIKE '%חזרת שיק%' OR description LIKE '%חזרת הוראת%'
            OR description LIKE '%late fee%')`,
      [workspaceId, today],
    );
    const months = await tx.all<{ income: string | null; expenses: string | null }>(
      `SELECT to_char(date, 'YYYY-MM') AS m,
              SUM(CASE WHEN kind = 'income' THEN personal_amount ELSE 0 END)::text AS income,
              SUM(CASE WHEN kind = 'expense' THEN -personal_amount ELSE 0 END)::text AS expenses
         FROM transactions
        WHERE ${base}
          AND date >= ($2::date - INTERVAL '3 months')::date
          AND date < date_trunc('month', $2::date)::date
        GROUP BY to_char(date, 'YYYY-MM')`,
      [workspaceId, today],
    );
    return {
      overdraftMonths: overdraft?.n ?? 0,
      installmentAmount: installment?.inst == null ? null : toNumber(installment.inst),
      installmentTotal: installment?.total == null ? null : toNumber(installment.total),
      newLoans: loans?.n ?? 0,
      lateFees: late?.n ?? 0,
      months: months.map((row) => ({
        income: toNumber(row.income ?? 0),
        expenses: toNumber(row.expenses ?? 0),
      })),
    };
  });
}
