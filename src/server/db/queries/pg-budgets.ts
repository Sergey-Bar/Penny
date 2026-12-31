import "server-only";

import { getWorkspaceSetting, inWorkspace, setWorkspaceSetting, type SqlClient } from "@penny/db";
import { parseMoves, type BudgetMoves } from "@/lib/budget-moves";
import { roundCents } from "@/lib/money";
import { israelNoon, toLocalISODate } from "@/server/lib/date-utils";

export interface BudgetRow {
  categoryId: number;
  monthlyAmount: number;
  isAuto: boolean;
}

export async function getAllBudgetsPg(
  client: SqlClient,
  workspaceId: number,
): Promise<BudgetRow[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      categoryId: string;
      monthlyAmount: string;
      isAuto: boolean;
    }>(
      `SELECT category_id::text AS "categoryId", monthly_amount::text AS "monthlyAmount",
              is_auto AS "isAuto"
         FROM budgets WHERE workspace_id = $1`,
      [workspaceId],
    );
    return rows.map((row) => ({
      categoryId: Number(row.categoryId),
      monthlyAmount: Number(row.monthlyAmount),
      isAuto: row.isAuto === true,
    }));
  });
}

// One-month budget moves ("move from X"), kept as a JSON workspace setting.
export async function getBudgetMovesPg(
  client: SqlClient,
  workspaceId: number,
): Promise<BudgetMoves> {
  try {
    const raw = await getWorkspaceSetting(client, String(workspaceId), "budget_moves");
    return parseMoves(JSON.parse(raw ?? "{}"));
  } catch {
    return {};
  }
}

export async function setBudgetMovesPg(
  client: SqlClient,
  workspaceId: number,
  moves: BudgetMoves,
): Promise<void> {
  await setWorkspaceSetting(client, String(workspaceId), "budget_moves", JSON.stringify(moves));
}

/** Income of each of the last `months` complete months (0 for months with none), and this month so far. */
export async function getMonthlyIncomesPg(
  client: SqlClient,
  workspaceId: number,
  months = 12,
  now = israelNoon(),
): Promise<{ past: number[]; current: number }> {
  const from = toLocalISODate(new Date(now.getFullYear(), now.getMonth() - months, 1));
  const rows = await inWorkspace(client, workspaceId, async (tx) =>
    tx.all<{ month: string; income: string }>(
      `SELECT to_char(date, 'YYYY-MM') AS month, SUM(cash_amount)::text AS income
         FROM v_cash_rows
        WHERE workspace_id = $1 AND flow_type = 'income' AND date >= $2::date
        GROUP BY to_char(date, 'YYYY-MM')`,
      [workspaceId, from],
    ),
  );
  const byMonth = new Map(rows.map((row) => [row.month, roundCents(Number(row.income ?? 0))]));
  const key = (d: Date) => toLocalISODate(d).slice(0, 7);
  const past: number[] = [];
  for (let i = months; i >= 1; i--)
    past.push(byMonth.get(key(new Date(now.getFullYear(), now.getMonth() - i, 1))) ?? 0);
  // Leading empty months are before the data starts, not weak months.
  while (past.length && past[0] === 0) past.shift();
  return { past, current: byMonth.get(key(now)) ?? 0 };
}

export interface MemberBudgetRow {
  categoryId: number;
  categoryName: string;
  monthlyAmount: number;
  spent: number;
}

function assertMemberAmount(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000)
    throw new Error("amount must be between 0 and 10,000,000");
  return roundCents(amount);
}

export async function listMemberBudgetsPg(
  client: SqlClient,
  workspaceId: number,
  memberId: string,
  from: string,
  to: string,
): Promise<MemberBudgetRow[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      categoryId: string;
      categoryName: string;
      monthlyAmount: string;
      spent: string;
    }>(
      `SELECT c.id::text AS "categoryId", c.name AS "categoryName",
              COALESCE(mb.monthly_amount, 0)::text AS "monthlyAmount",
              COALESCE(SUM(CASE WHEN t.kind = 'expense' AND NOT t.is_excluded
                                THEN ABS(t.charged_amount) ELSE 0 END), 0)::text AS spent
         FROM categories c
         LEFT JOIN member_budgets mb
           ON mb.workspace_id = c.workspace_id AND mb.category_id = c.id AND mb.member_id = $1
         LEFT JOIN transactions t
           ON t.workspace_id = c.workspace_id AND t.category_id = c.id AND t.owner = $1
          AND t.date >= $2::date AND t.date <= $3::date AND t.kind = 'expense'
          AND NOT t.is_excluded
        WHERE c.workspace_id = $4 AND c.kind = 'expense'
        GROUP BY c.id, c.name, mb.monthly_amount
        ORDER BY c.name`,
      [memberId, from, to, workspaceId],
    );
    return rows.map((row) => ({
      categoryId: Number(row.categoryId),
      categoryName: row.categoryName,
      monthlyAmount: roundCents(Number(row.monthlyAmount)),
      spent: roundCents(Number(row.spent)),
    }));
  });
}

export async function setMemberBudgetPg(
  client: SqlClient,
  workspaceId: number,
  memberId: string,
  categoryId: number,
  amount: number,
): Promise<void> {
  const value = assertMemberAmount(amount);
  await inWorkspace(client, workspaceId, async (tx) => {
    const category = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM categories WHERE workspace_id = $1 AND id = $2 AND kind = 'expense'",
      [workspaceId, categoryId],
    );
    if (!category) throw new Error("unknown category");
    await tx.query(
      `INSERT INTO member_budgets (workspace_id, member_id, category_id, monthly_amount)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (workspace_id, member_id, category_id)
       DO UPDATE SET monthly_amount = EXCLUDED.monthly_amount, updated_at = now()`,
      [workspaceId, memberId, categoryId, value],
    );
  });
}

export async function deleteMemberBudgetPg(
  client: SqlClient,
  workspaceId: number,
  memberId: string,
  categoryId: number,
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      "DELETE FROM member_budgets WHERE workspace_id = $1 AND member_id = $2 AND category_id = $3",
      [workspaceId, memberId, categoryId],
    );
  });
}

/** Total member spend for the month, across categories, useful for the member summary. */
export async function memberSpendingPg(
  client: SqlClient,
  workspaceId: number,
  memberId: string,
  from: string,
  to: string,
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ total: string }>(
      `SELECT COALESCE(SUM(ABS(charged_amount)), 0)::text AS total
         FROM transactions
        WHERE workspace_id = $1 AND owner = $2 AND kind = 'expense'
          AND NOT is_excluded AND date >= $3::date AND date <= $4::date`,
      [workspaceId, memberId, from, to],
    );
    return roundCents(Number(row?.total ?? 0));
  });
}
