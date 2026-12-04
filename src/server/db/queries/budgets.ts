import "server-only";

import { roundSums } from "@/lib/money";
import { getDb } from "../index";
import { toLocalISODate, israelNoon } from "../../lib/date-utils";
import { getWorkspaceSetting, setWorkspaceSetting } from "./settings";
import { parseMoves, type BudgetMoves } from "@/lib/budget-moves";

export interface BudgetRow {
  categoryId: number;
  monthlyAmount: number;
  isAuto: boolean;
}

export function getAllBudgets(workspaceId: number): BudgetRow[] {
  const rows = getDb()
    .prepare(
      `SELECT category_id as categoryId, monthly_amount as monthlyAmount, is_auto as isAuto
       FROM budgets WHERE workspace_id = ?`,
    )
    .all(workspaceId) as {
    categoryId: number;
    monthlyAmount: number;
    isAuto: number;
  }[];
  return rows.map((r) => ({
    categoryId: r.categoryId,
    monthlyAmount: r.monthlyAmount,
    isAuto: r.isAuto === 1,
  }));
}

/** @unfinished unused since 6a643de (2026-11-21) removed its last caller; kept for the owner to decide */
export function getBudgetForCategory(workspaceId: number, categoryId: number): BudgetRow | null {
  const row = getDb()
    .prepare(
      `SELECT category_id as categoryId, monthly_amount as monthlyAmount, is_auto as isAuto
       FROM budgets WHERE workspace_id = ? AND category_id = ?`,
    )
    .get(workspaceId, categoryId) as
    { categoryId: number; monthlyAmount: number; isAuto: number } | undefined;
  if (!row) return null;
  return {
    categoryId: row.categoryId,
    monthlyAmount: row.monthlyAmount,
    isAuto: row.isAuto === 1,
  };
}

/** @unfinished unused since 4447003 (2026-11-14) removed its last caller; kept for the owner to decide */
export function setBudget(
  workspaceId: number,
  categoryId: number,
  amount: number,
  isAuto = false,
): void {
  getDb()
    .prepare(
      `INSERT INTO budgets (workspace_id, category_id, monthly_amount, is_auto, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(workspace_id, category_id) DO UPDATE SET
         monthly_amount = excluded.monthly_amount,
         is_auto = excluded.is_auto,
         updated_at = excluded.updated_at`,
    )
    .run(workspaceId, categoryId, amount, isAuto ? 1 : 0);
}

/** @unfinished unused since 6a643de (2026-11-21) removed its last caller; kept for the owner to decide */
export function deleteBudget(workspaceId: number, categoryId: number): void {
  getDb()
    .prepare("DELETE FROM budgets WHERE workspace_id = ? AND category_id = ?")
    .run(workspaceId, categoryId);
}

interface AutoSpend {
  categoryId: number;
  amount: number;
}

/**
 * Auto-budget default: average monthly spend across the last N completed
 * calendar months (excluding the current month). Divides by the number of
 * periods in the window, so a category that spent in only one of three months
 * is averaged at a third of that spend instead of counting as its normal month.
 */
export function getAutoBudgetAverage(workspaceId: number, monthsBack: number = 3): AutoSpend[] {
  const now = israelNoon();
  const periods: { from: string; to: string }[] = [];
  for (let i = 1; i <= monthsBack; i++) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
    periods.push({
      from: toLocalISODate(start),
      to: toLocalISODate(end),
    });
  }

  const db = getDb();
  const totals = new Map<number, number>();

  for (const { from, to } of periods) {
    const rows = roundSums(
      db
        .prepare(
          `SELECT category_id as categoryId, SUM(spend) as amount
         FROM v_spend_rows
         WHERE workspace_id = ? AND date >= ? AND date <= ? AND category_id IS NOT NULL
         GROUP BY category_id`,
        )
        .all(workspaceId, from, to) as AutoSpend[],
      "amount",
    );

    for (const r of rows) {
      if (r.amount <= 0) continue;
      totals.set(r.categoryId, (totals.get(r.categoryId) ?? 0) + r.amount);
    }
  }

  const result: AutoSpend[] = [];
  const periodCount = periods.length || 1;
  for (const [categoryId, total] of totals) {
    result.push({ categoryId, amount: total / periodCount });
  }
  return result;
}

// One-month budget moves ("move from X"), kept as a JSON workspace setting.
export function getBudgetMoves(workspaceId: number): BudgetMoves {
  try {
    return parseMoves(JSON.parse(getWorkspaceSetting(workspaceId, "budget_moves") ?? "{}"));
  } catch {
    return {};
  }
}

export function setBudgetMoves(workspaceId: number, moves: BudgetMoves): void {
  setWorkspaceSetting(workspaceId, "budget_moves", JSON.stringify(moves));
}

/** Income of each of the last `months` complete months (0 for months with none), and this month so far. */
export function getMonthlyIncomes(workspaceId: number, months = 12, now = israelNoon()) {
  const from = toLocalISODate(new Date(now.getFullYear(), now.getMonth() - months, 1));
  const rows = roundSums(
    getDb()
      .prepare(
        `SELECT substr(date, 1, 7) as month, SUM(cash_amount) as income FROM v_cash_rows
       WHERE workspace_id = ? AND flow_type = 'income' AND date >= ?
       GROUP BY month`,
      )
      .all(workspaceId, from) as { month: string; income: number }[],
    "income",
  );
  const byMonth = new Map(rows.map((r) => [r.month, r.income]));
  const key = (d: Date) => toLocalISODate(d).slice(0, 7);
  const past: number[] = [];
  for (let i = months; i >= 1; i--)
    past.push(byMonth.get(key(new Date(now.getFullYear(), now.getMonth() - i, 1))) ?? 0);
  // Leading empty months are before the data starts, not weak months.
  while (past.length && past[0] === 0) past.shift();
  return { past, current: byMonth.get(key(now)) ?? 0 };
}
