import { israelNoon, toLocalISODate } from "@penny/core/dates";
import { withWorkspace, type SqlClient, type SqlValue } from "../client";
import type { BudgetMode, CategoryKind } from "./categories";
import {
  TRANSACTION_ROW_SELECT,
  mapTransactionRow,
  type TransactionDetail,
  type TransactionDetailRow,
} from "./transaction-row";

export type BudgetSource = "own" | "rollup" | "leaf";

export interface CategoryDailySpend {
  date: string;
  amount: number;
}

export interface CategoryTopMerchant {
  merchant: string;
  amount: number;
  count: number;
}

export interface CategoryChildBreakdown {
  id: number;
  name: string;
  color: string;
  icon: string | null;
  spent: number;
  budget: number;
  budgetMode: BudgetMode;
  isAutoBudget: boolean;
  percentSpent: number;
}

export interface CategoryDetail {
  category: {
    id: number;
    parentId: number | null;
    name: string;
    color: string;
    icon: string | null;
    kind: CategoryKind;
    budgetMode: BudgetMode;
    isParent: boolean;
  };
  spent: number;
  budget: number;
  isAutoBudget: boolean;
  budgetSource: BudgetSource;
  vsTypical: { typical: number; percentDiff: number } | null;
  remaining: number;
  percentSpent: number;
  transactionCount: number;
  avgPerTransaction: number;
  vsLastMonth: number | null;
  prevSpent: number;
  prevPeriodLabel: string;
  dailySpend: CategoryDailySpend[];
  topMerchants: CategoryTopMerchant[];
  transactions: TransactionDetail[];
  needsReviewTransactions: TransactionDetail[];
  needsReviewCount: number;
  period: { from: string; to: string };
  children: CategoryChildBreakdown[] | null;
}

export interface CategoryDetailQuery {
  from?: string;
  to?: string;
  now?: Date;
}

interface CategoryRow extends Record<string, unknown> {
  id: string;
  parent_id: string | null;
  name: string;
  color: string;
  icon: string | null;
  kind: CategoryKind;
  budget_mode: BudgetMode;
}

interface CategoryRef {
  id: number;
  parentId: number | null;
  name: string;
  color: string;
  icon: string | null;
  kind: CategoryKind;
  budgetMode: BudgetMode;
}

const roundCents = (n: number): number => {
  if (!Number.isFinite(n)) return 0;
  const cents = Math.round(Number((Math.abs(n) * 100).toPrecision(12)));
  return (n < 0 ? -1 : 1) * (cents / 100);
};

async function loadCategories(tx: SqlClient, workspaceId: string): Promise<CategoryRef[]> {
  const rows = await tx.all<CategoryRow>(
    `SELECT id::text AS id, parent_id::text AS parent_id, name, color, icon, kind, budget_mode
       FROM categories
      WHERE workspace_id = $1
      ORDER BY name`,
    [workspaceId],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    parentId: row.parent_id == null ? null : Number(row.parent_id),
    name: row.name,
    color: row.color,
    icon: row.icon,
    kind: row.kind,
    budgetMode: row.budget_mode,
  }));
}

async function loadBudgets(tx: SqlClient, workspaceId: string): Promise<Map<number, number>> {
  const rows = await tx.all<{ category_id: string; monthly_amount: string }>(
    `SELECT category_id::text AS category_id, monthly_amount::text AS monthly_amount
       FROM budgets
      WHERE workspace_id = $1`,
    [workspaceId],
  );
  const budgets = new Map<number, number>();
  for (const row of rows) budgets.set(Number(row.category_id), Number(row.monthly_amount));
  return budgets;
}

/** Average monthly spend over the last N completed calendar months, excluding the current one. */
async function loadAutoBudgets(
  tx: SqlClient,
  workspaceId: string,
  now: Date,
  monthsBack = 3,
): Promise<Map<number, number>> {
  const periods: { from: string; to: string }[] = [];
  for (let i = 1; i <= monthsBack; i++) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
    periods.push({ from: toLocalISODate(start), to: toLocalISODate(end) });
  }
  const totals = new Map<number, number>();
  for (const period of periods) {
    const rows = await tx.all<{ category_id: string; amount: string }>(
      `SELECT category_id::text AS category_id, SUM(spend)::text AS amount
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
          AND category_id IS NOT NULL
        GROUP BY category_id`,
      [workspaceId, period.from, period.to],
    );
    for (const row of rows) {
      const amount = roundCents(Number(row.amount));
      if (amount <= 0) continue;
      const id = Number(row.category_id);
      totals.set(id, (totals.get(id) ?? 0) + amount);
    }
  }
  const periodCount = periods.length || 1;
  const averages = new Map<number, number>();
  for (const [categoryId, total] of totals) averages.set(categoryId, total / periodCount);
  return averages;
}

/** Daily spend for one category across the inclusive date range, zero-filled per calendar day. */
async function categorySpendByDay(
  tx: SqlClient,
  workspaceId: string,
  categoryId: number,
  from: string,
  to: string,
): Promise<CategoryDailySpend[]> {
  const rows = await tx.all<{ date: string; amount: string }>(
    `WITH RECURSIVE days(d) AS (
       SELECT $2::date
       UNION ALL
       SELECT d + 1 FROM days WHERE d < $3::date
     )
     SELECT days.d::text AS date, COALESCE(SUM(t.spend), 0)::text AS amount
       FROM days
       LEFT JOIN v_spend_rows t
         ON t.date = days.d
        AND t.workspace_id = $1
        AND t.category_id = $4
      GROUP BY days.d
      ORDER BY days.d ASC`,
    [workspaceId, from, to, categoryId],
  );
  return rows.map((row) => ({ date: row.date, amount: roundCents(Number(row.amount)) }));
}

async function topMerchantsForCategory(
  tx: SqlClient,
  workspaceId: string,
  categoryId: number,
  from: string,
  to: string,
  limit: number,
): Promise<CategoryTopMerchant[]> {
  const rows = await tx.all<{ merchant: string; amount: string; count: string }>(
    `SELECT description AS merchant, SUM(spend)::text AS amount,
            COUNT(DISTINCT transaction_id)::text AS count
       FROM v_spend_rows
      WHERE workspace_id = $1 AND category_id = $2
        AND date >= $3::date AND date <= $4::date
      GROUP BY description
      ORDER BY SUM(spend) DESC
      LIMIT $5`,
    [workspaceId, categoryId, from, to, limit],
  );
  return rows.map((row) => ({
    merchant: row.merchant,
    amount: roundCents(Number(row.amount)),
    count: Number(row.count),
  }));
}

function aggregateTopMerchants(perCategory: CategoryTopMerchant[][]): CategoryTopMerchant[] {
  const merged = new Map<string, { amount: number; count: number }>();
  for (const list of perCategory) {
    for (const item of list) {
      const current = merged.get(item.merchant) ?? { amount: 0, count: 0 };
      current.amount += item.amount;
      current.count += item.count;
      merged.set(item.merchant, current);
    }
  }
  return Array.from(merged.entries())
    .map(([merchant, value]) => ({ merchant, amount: value.amount, count: value.count }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6);
}

async function loadTransactions(
  tx: SqlClient,
  workspaceId: string,
  categoryId: number,
  targetIds: number[],
  isParent: boolean,
  from: string,
  to: string,
  kind: "expense" | "income",
): Promise<{ transactions: TransactionDetail[]; total: number }> {
  const conditions = [
    "t.workspace_id = $1",
    "t.deleted_at IS NULL",
    "t.date >= $2::date",
    "t.date <= $3::date",
  ];
  const params: SqlValue[] = [workspaceId, from, to];
  if (isParent) {
    const placeholders = targetIds.map((id) => {
      params.push(id);
      return `$${params.length}`;
    });
    conditions.push(
      `EXISTS (SELECT 1 FROM category_transactions ct WHERE ct.id = t.id AND COALESCE(ct.category_id, 0) IN (${placeholders.join(",")}))`,
    );
  } else {
    params.push(categoryId);
    conditions.push(
      `EXISTS (SELECT 1 FROM category_transactions ct WHERE ct.id = t.id AND COALESCE(ct.category_id, 0) = $${params.length})`,
    );
  }
  params.push(kind);
  conditions.push(`t.kind = $${params.length}`);
  const where = conditions.join(" AND ");
  const count = await tx.get<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM transactions t WHERE ${where}`,
    params,
  );
  const rows = await tx.all<TransactionDetailRow>(
    `${TRANSACTION_ROW_SELECT}
      WHERE ${where}
      ORDER BY t.date DESC, t.id DESC
      LIMIT 50`,
    params,
  );
  return { transactions: rows.map(mapTransactionRow), total: Number(count?.total ?? 0) };
}

export async function getCategoryDetail(
  client: SqlClient,
  workspaceId: string,
  categoryId: number,
  query: CategoryDetailQuery = {},
): Promise<CategoryDetail | null> {
  if (!Number.isFinite(categoryId)) return null;
  const now = israelNoon(query.now);
  const defaultFrom = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const defaultTo = toLocalISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const from = query.from ?? defaultFrom;
  const to = query.to ?? defaultTo;

  const fromDate = new Date(from);
  const prevMonthStart = new Date(fromDate.getFullYear(), fromDate.getMonth() - 1, 1);
  const prevMonthEnd = new Date(fromDate.getFullYear(), fromDate.getMonth(), 0);
  const prevFrom = toLocalISODate(prevMonthStart);
  const prevTo = toLocalISODate(prevMonthEnd);

  return withWorkspace(client, workspaceId, async (tx) => {
    const allCategories = await loadCategories(tx, workspaceId);
    const category = allCategories.find((candidate) => candidate.id === categoryId);
    if (!category) return null;

    const children = allCategories.filter((candidate) => candidate.parentId === categoryId);
    const isParent = children.length > 0;
    const targetIds = isParent ? children.map((child) => child.id) : [categoryId];

    const perTargetDaily: CategoryDailySpend[][] = [];
    for (const targetId of targetIds) {
      perTargetDaily.push(await categorySpendByDay(tx, workspaceId, targetId, from, to));
    }
    const dailyMap = new Map<string, number>();
    for (const series of perTargetDaily) {
      for (const point of series) {
        dailyMap.set(point.date, (dailyMap.get(point.date) ?? 0) + point.amount);
      }
    }
    const dailySpend = Array.from(dailyMap.entries())
      .map(([date, amount]) => ({ date, amount }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const spent = dailySpend.reduce((sum, point) => sum + point.amount, 0);

    const budgets = await loadBudgets(tx, workspaceId);
    const autoBudgets = await loadAutoBudgets(tx, workspaceId, now, 3);

    const isTracking = category.budgetMode === "tracking";
    let budget = 0;
    let isAutoBudget = false;
    let budgetSource: BudgetSource = "leaf";

    if (isParent) {
      const ownExplicit = budgets.get(categoryId);
      const usesOwn = !isTracking && ownExplicit !== undefined;
      if (usesOwn && ownExplicit !== undefined) {
        budget = ownExplicit;
        isAutoBudget = false;
        budgetSource = "own";
      } else {
        budget = children.reduce((sum, child) => {
          if (child.budgetMode === "tracking") return sum;
          const explicit = budgets.get(child.id);
          const auto = autoBudgets.get(child.id) ?? 0;
          return sum + (explicit ?? auto);
        }, 0);
        isAutoBudget = children.every((child) => budgets.get(child.id) === undefined);
        budgetSource = "rollup";
      }
    } else {
      const explicitBudget = budgets.get(categoryId);
      const autoAmount = autoBudgets.get(categoryId) ?? 0;
      budget = isTracking ? 0 : (explicitBudget ?? autoAmount);
      isAutoBudget = !isTracking && explicitBudget === undefined;
      budgetSource = "leaf";
    }

    let vsTypical: { typical: number; percentDiff: number } | null = null;
    if (isParent) {
      if (budgetSource !== "own") {
        const typical = children.reduce((sum, child) => sum + (autoBudgets.get(child.id) ?? 0), 0);
        if (typical > 0) {
          vsTypical = { typical, percentDiff: ((spent - typical) / typical) * 100 };
        }
      }
    } else {
      const autoAmount = autoBudgets.get(categoryId) ?? 0;
      vsTypical =
        isTracking && autoAmount > 0
          ? { typical: autoAmount, percentDiff: ((spent - autoAmount) / autoAmount) * 100 }
          : null;
    }

    let prevSpent = 0;
    for (const targetId of targetIds) {
      const series = await categorySpendByDay(tx, workspaceId, targetId, prevFrom, prevTo);
      for (const point of series) prevSpent += point.amount;
    }
    const vsLastMonth = prevSpent > 0 ? ((spent - prevSpent) / prevSpent) * 100 : null;

    const filterKind = category.kind === "income" ? "income" : "expense";
    const { transactions, total: transactionCount } = await loadTransactions(
      tx,
      workspaceId,
      categoryId,
      targetIds,
      isParent,
      from,
      to,
      filterKind,
    );
    const needsReviewTransactions = transactions.filter((transaction) => transaction.needsReview);
    let topMerchants: CategoryTopMerchant[];
    if (isParent) {
      const perChild: CategoryTopMerchant[][] = [];
      for (const child of children) {
        perChild.push(await topMerchantsForCategory(tx, workspaceId, child.id, from, to, 12));
      }
      topMerchants = aggregateTopMerchants(perChild);
    } else {
      topMerchants = await topMerchantsForCategory(tx, workspaceId, categoryId, from, to, 6);
    }

    const avgPerTransaction = transactionCount > 0 ? spent / transactionCount : 0;

    const childrenBreakdown = isParent
      ? children
          .map((child) => {
            const series = perTargetDaily[targetIds.indexOf(child.id)];
            const childSpent = series.reduce((sum, point) => sum + point.amount, 0);
            const childExplicit = budgets.get(child.id);
            const childAuto = autoBudgets.get(child.id) ?? 0;
            const childIsTracking = child.budgetMode === "tracking";
            const childBudget = childIsTracking ? 0 : (childExplicit ?? childAuto);
            return {
              id: child.id,
              name: child.name,
              color: child.color,
              icon: child.icon,
              spent: childSpent,
              budget: childBudget,
              budgetMode: child.budgetMode,
              isAutoBudget: !childIsTracking && childExplicit === undefined,
              percentSpent: childBudget > 0 ? (childSpent / childBudget) * 100 : 0,
            };
          })
          .sort((a, b) => b.spent - a.spent)
      : null;

    return {
      category: {
        id: category.id,
        parentId: category.parentId,
        name: category.name,
        color: category.color,
        icon: category.icon,
        kind: category.kind,
        budgetMode: category.budgetMode,
        isParent,
      },
      spent,
      budget,
      isAutoBudget,
      budgetSource,
      vsTypical,
      remaining: Math.max(0, budget - spent),
      percentSpent: budget > 0 ? (spent / budget) * 100 : 0,
      transactionCount,
      avgPerTransaction,
      vsLastMonth,
      prevSpent,
      prevPeriodLabel: prevMonthStart.toLocaleDateString("en-US", { month: "long" }),
      dailySpend,
      topMerchants,
      transactions,
      needsReviewTransactions,
      needsReviewCount: needsReviewTransactions.length,
      period: { from, to },
      children: childrenBreakdown,
    };
  });
}
