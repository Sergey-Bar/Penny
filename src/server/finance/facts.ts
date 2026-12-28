import "server-only";

import { inWorkspace, type SqlClient } from "@penny/db";
import { ownerClause } from "@/server/lib/owner-scope";
import type { FlowType } from "@/lib/flows";

/**
 * The one place reports read money from. Both views already settle the rules that used to be
 * repeated in every query: completed only, excluded rows out, business share applied, refunds
 * counted as negative spending, internal transfers neutral. Change a rule here, once.
 */

const num = (raw: unknown): number => Number(raw ?? 0);

/** Convert SQLite `?` placeholders from ownerClause to PostgreSQL `$n`, numbering from `start`. */
function pgPlaceholders(sql: string, start: number): string {
  let i = start;
  return sql.replace(/\?/g, () => `$${i++}`);
}

export interface CashTotals {
  income: number;
  /** Spending net of refunds. Positive means money went out. */
  spend: number;
  net: number;
}

export async function cashBetween(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<CashTotals> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const o = ownerClause("", { viaTransaction: true });
    const excluded = excludeAccountNumbers.length
      ? ` AND account_number NOT IN (${excludeAccountNumbers.map((_, i) => `$${i + 4}`).join(",")})`
      : "";
    const ownerStart = 4 + excludeAccountNumbers.length;
    const ownerSql = o.sql ? pgPlaceholders(o.sql, ownerStart) : "";
    const row = await tx.get<{ income: string; spend: string }>(
      `SELECT COALESCE(SUM(CASE WHEN flow_type = 'income' THEN cash_amount END), 0)::text AS income,
              COALESCE(SUM(CASE WHEN flow_type <> 'income' THEN -cash_amount END), 0)::text AS spend
         FROM v_cash_rows
        WHERE workspace_id = $1 AND date >= $2 AND date <= $3${excluded}${ownerSql}`,
      [workspaceId, from, to, ...excludeAccountNumbers, ...o.params],
    );
    const income = num(row?.income);
    const spend = num(row?.spend);
    return { income, spend, net: income - spend };
  });
}

export async function spendBetween(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ total: string }>(
      `SELECT COALESCE(SUM(spend), 0)::text AS total FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2 AND date <= $3`,
      [workspaceId, from, to],
    );
    return num(row?.total);
  });
}

export async function incomeBetween(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ total: string }>(
      `SELECT COALESCE(SUM(cash_amount), 0)::text AS total FROM v_cash_rows
        WHERE workspace_id = $1 AND flow_type = 'income' AND date >= $2 AND date <= $3`,
      [workspaceId, from, to],
    );
    return num(row?.total);
  });
}

export async function spendByCategory(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
): Promise<{ categoryId: number; amount: number }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ categoryId: string; amount: string }>(
      `SELECT category_id::int AS "categoryId", SUM(spend)::text AS amount
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2 AND date <= $3 AND category_id IS NOT NULL
        GROUP BY category_id`,
      [workspaceId, from, to],
    );
    return rows.map((row) => ({
      categoryId: Number(row.categoryId),
      amount: num(row.amount),
    }));
  });
}

export interface FlowTotal {
  flowType: FlowType;
  count: number;
  total: number;
}

/** Every row grouped by what it does. The parts must add up to the whole; the tests enforce it. */
export async function flowTotals(client: SqlClient, workspaceId: number): Promise<FlowTotal[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ flowType: FlowType; count: string; total: string }>(
      `SELECT flow_type AS "flowType", COUNT(*)::text AS count,
              COALESCE(SUM(charged_amount), 0)::text AS total
         FROM transactions WHERE workspace_id = $1 GROUP BY flow_type ORDER BY flow_type`,
      [workspaceId],
    );
    return rows.map((row) => ({
      flowType: row.flowType,
      count: Number(row.count),
      total: num(row.total),
    }));
  });
}

/** Sum of every stored amount, the other side of the flowTotals invariant. */
export async function transactionsTotal(client: SqlClient, workspaceId: number): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ total: string }>(
      `SELECT COALESCE(SUM(charged_amount), 0)::text AS total FROM transactions WHERE workspace_id = $1`,
      [workspaceId],
    );
    return num(row?.total);
  });
}
