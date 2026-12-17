import { budgetMonthByKey, budgetMonthRange, shiftBudgetMonthKey } from "@penny/core/period";
import {
  monthRecap,
  yearRecap,
  type MonthRecap,
  type RecapCategory,
  type RecapExpense,
  type RecapInput,
  type RecapRange,
  type YearRecap,
} from "@penny/core/recap";
import { withWorkspace, type SqlClient } from "../client";

export interface RecapQuery {
  /** YYYY-MM-DD in the household's zone; days after it are not counted yet. */
  today: string;
  /** YYYY-MM; defaults to the last complete household month. */
  month?: string;
  /** YYYY; switches to the yearly recap. */
  year?: string;
}

export type RecapResult = { mode: "month"; recap: MonthRecap } | { mode: "year"; recap: YearRecap };

const pad = (n: number) => String(n).padStart(2, "0");

function numberOrThrow(value: string | null, field: string): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) throw new Error(`[recap] invalid ${field}`);
  return parsed;
}

/** The plan's monthStartDay; a missing or corrupt setting keeps the calendar month. */
function monthStartDay(raw: string | undefined): number {
  if (!raw) return 1;
  try {
    const plan = JSON.parse(raw) as { monthStartDay?: unknown };
    const day = Number(plan.monthStartDay);
    return Number.isInteger(day) && day >= 1 && day <= 28 ? day : 1;
  } catch {
    return 1;
  }
}

/**
 * Reads one household month or year and runs the shared pure recap engine. Both the legacy recap
 * SQLite route and the v3 route use the same engine, so the numbers cannot diverge.
 */
export async function getRecap(
  client: SqlClient,
  workspaceId: string,
  query: RecapQuery,
): Promise<RecapResult> {
  const { today } = query;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error("[recap] today must be YYYY-MM-DD");
  if (query.month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(query.month))
    throw new Error("[recap] month must be YYYY-MM");
  if (query.year && !/^\d{4}$/.test(query.year)) throw new Error("[recap] year must be YYYY");

  return withWorkspace(client, workspaceId, async (tx) => {
    const stored = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = 'financial_plan'",
      [workspaceId],
    );
    const startDay = monthStartDay(stored?.value);
    // Nothing asked: the last complete household month.
    const target = query.month ?? shiftBudgetMonthKey(budgetMonthRange(startDay, today).key, -1);
    // Month mode looks back two years for the "under budget" run.
    const keys = query.year
      ? Array.from({ length: 12 }, (_, i) => `${query.year}-${pad(i + 1)}`)
      : Array.from({ length: 25 }, (_, i) => shiftBudgetMonthKey(target, i - 24));
    const periods: Record<string, RecapRange> = {};
    for (const key of keys) {
      const range = budgetMonthByKey(startDay, key);
      periods[key] = { from: range.from, to: range.to };
    }
    const from = periods[keys[0]].from;
    const to = periods[keys[keys.length - 1]].to;

    const expenseRows = await tx.all<{
      date: string;
      amount: string;
      category_id: string | null;
      description: string;
    }>(
      `SELECT t.date::text AS date, (-t.charged_amount)::text AS amount,
              COALESCE(c.parent_id, c.id)::text AS category_id, t.description
         FROM category_transactions t
         LEFT JOIN categories c ON c.workspace_id = t.workspace_id AND c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date
          AND t.status = 'completed' AND NOT t.is_excluded AND t.kind = 'expense'`,
      [workspaceId, from, to],
    );
    const incomeRows = await tx.all<{ date: string; amount: string }>(
      `SELECT t.date::text AS date, t.charged_amount::text AS amount
         FROM transactions t
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date
          AND t.status = 'completed' AND NOT t.is_excluded AND t.kind = 'income'`,
      [workspaceId, from, to],
    );
    const categoryRows = await tx.all<{ id: string; name: string; need_type: string | null }>(
      "SELECT id::text AS id, name, need_type FROM categories WHERE workspace_id = $1",
      [workspaceId],
    );
    // Top-level budgets only, so parents and children do not count twice.
    const budget = await tx.get<{ total: string | null }>(
      `SELECT COALESCE(SUM(b.monthly_amount), 0)::text AS total
         FROM budgets b
         JOIN categories c ON c.workspace_id = b.workspace_id AND c.id = b.category_id
        WHERE b.workspace_id = $1 AND c.parent_id IS NULL`,
      [workspaceId],
    );

    const expenses: RecapExpense[] = expenseRows.map((row) => ({
      date: row.date,
      amount: numberOrThrow(row.amount, "expense amount"),
      categoryId: row.category_id === null ? null : Number(row.category_id),
      description: row.description,
    }));
    const categories: RecapCategory[] = categoryRows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      needType: row.need_type,
    }));
    // Income is bucketed by household month, not by the calendar month on the row.
    const income: Record<string, number> = {};
    for (const key of keys) {
      const range = periods[key];
      let total = 0;
      for (const row of incomeRows)
        if (row.date >= range.from && row.date <= range.to)
          total += numberOrThrow(row.amount, "income amount");
      if (total) income[key] = total;
    }

    const input: RecapInput = {
      expenses,
      income,
      categories,
      budgetTotal: numberOrThrow(budget?.total ?? "0", "budget total"),
      today,
      periods,
    };
    return query.year
      ? { mode: "year", recap: yearRecap(Number(query.year), input) }
      : { mode: "month", recap: monthRecap(target, input) };
  });
}
