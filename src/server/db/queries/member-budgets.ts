import "server-only";

import { getDb } from "../index";

export interface MemberBudgetRow {
  categoryId: number;
  categoryName: string;
  monthlyAmount: number;
  spent: number;
}

function assertAmount(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000)
    throw new Error("amount must be between 0 and 10,000,000");
  return Math.round(amount * 100) / 100;
}

/** Budgets and this month's member spend for one category list. Months are YYYY-MM, inclusive. */
export function listMemberBudgets(
  workspaceId: number,
  memberId: string,
  from: string,
  to: string,
): MemberBudgetRow[] {
  const rows = getDb()
    .prepare(
      `SELECT c.id AS categoryId, c.name AS categoryName,
              COALESCE(mb.monthly_amount, 0) AS monthlyAmount,
              COALESCE(SUM(CASE WHEN t.kind = 'expense' AND t.is_excluded = 0
                                THEN ABS(t.charged_amount) ELSE 0 END), 0) AS spent
       FROM categories c
       LEFT JOIN member_budgets mb
         ON mb.workspace_id = c.workspace_id AND mb.category_id = c.id AND mb.member_id = ?
       LEFT JOIN transactions t
         ON t.workspace_id = c.workspace_id AND t.category_id = c.id AND t.owner = ?
        AND t.date >= ? AND t.date <= ? AND t.kind = 'expense' AND t.is_excluded = 0
       WHERE c.workspace_id = ? AND c.kind = 'expense'
       GROUP BY c.id
       ORDER BY c.name`,
    )
    .all(memberId, memberId, from, to, workspaceId) as {
    categoryId: number;
    categoryName: string;
    monthlyAmount: number;
    spent: number;
  }[];
  return rows.map((row) => ({
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    monthlyAmount: Math.round(row.monthlyAmount * 100) / 100,
    spent: Math.round(row.spent * 100) / 100,
  }));
}

export function setMemberBudget(
  workspaceId: number,
  memberId: string,
  categoryId: number,
  amount: number,
): void {
  const value = assertAmount(amount);
  const category = getDb()
    .prepare("SELECT 1 FROM categories WHERE workspace_id = ? AND id = ? AND kind = 'expense'")
    .get(workspaceId, categoryId);
  if (!category) throw new Error("unknown category");
  getDb()
    .prepare(
      `INSERT INTO member_budgets (workspace_id, member_id, category_id, monthly_amount)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(workspace_id, member_id, category_id)
       DO UPDATE SET monthly_amount = excluded.monthly_amount, updated_at = datetime('now')`,
    )
    .run(workspaceId, memberId, categoryId, value);
}

export function deleteMemberBudget(
  workspaceId: number,
  memberId: string,
  categoryId: number,
): void {
  getDb()
    .prepare(
      "DELETE FROM member_budgets WHERE workspace_id = ? AND member_id = ? AND category_id = ?",
    )
    .run(workspaceId, memberId, categoryId);
}

/** Total member spend for the month, across categories, useful for the member summary. */
export function memberSpending(
  workspaceId: number,
  memberId: string,
  from: string,
  to: string,
): number {
  const row = getDb()
    .prepare(
      `SELECT COALESCE(SUM(ABS(charged_amount)), 0) AS total FROM transactions
       WHERE workspace_id = ? AND owner = ? AND kind = 'expense' AND is_excluded = 0
         AND date >= ? AND date <= ?`,
    )
    .get(workspaceId, memberId, from, to) as { total: number };
  return Math.round(row.total * 100) / 100;
}
