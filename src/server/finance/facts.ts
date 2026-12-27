import "server-only";

import { ownerClause } from "@/server/lib/owner-scope";
import type { SqlClient, SqlValue } from "@penny/db";
import type { FlowType } from "@/lib/flows";

/**
 * The one place reports read money from. Both views already settle the rules that used to be
 * repeated in every query: completed only, excluded rows out, business share applied, refunds
 * counted as negative spending, internal transfers neutral. Change a rule here, once.
 */

/** Convert SQLite `?` placeholders to PostgreSQL `$n`, numbering from `start`. */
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
  const o = ownerClause("", { viaTransaction: true });
  const excluded = excludeAccountNumbers.length
    ? ` AND account_number NOT IN (${excludeAccountNumbers.map((_, i) => `$${i + 4}`).join(",")})`
    : "";
  const ownerStart = 4 + excludeAccountNumbers.length;
  const ownerSql = o.sql ? pgPlaceholders(o.sql, ownerStart) : "";
  const row = await client.get<{ income: number; spend: number }>(
    `SELECT COALESCE(SUM(CASE WHEN flow_type = 'income' THEN cash_amount END), 0) AS income,
               COALESCE(SUM(CASE WHEN flow_type <> 'income' THEN -cash_amount END), 0) AS spend
        FROM v_cash_rows
        WHERE workspace_id = $1 AND date >= $2 AND date <= $3${excluded}${ownerSql}`,
    [workspaceId, from, to, ...excludeAccountNumbers, ...o.params],
  );
  return { income: row.income, spend: row.spend, net: row.income - row.spend };
}

export async function spendBetween(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
): Promise<number> {
  const row = await client.get<{ total: number }>(
    `SELECT COALESCE(SUM(spend), 0) AS total FROM v_spend_rows
     WHERE workspace_id = $1 AND date >= $2 AND date <= $3`,
    [workspaceId, from, to],
  );
  return row.total;
}

export async function incomeBetween(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
): Promise<number> {
  const row = await client.get<{ total: number }>(
    `SELECT COALESCE(SUM(cash_amount), 0) AS total FROM v_cash_rows
     WHERE workspace_id = $1 AND flow_type = 'income' AND date >= $2 AND date <= $3`,
    [workspaceId, from, to],
  );
  return row.total;
}

export async function spendByCategory(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
): Promise<{ categoryId: number; amount: number }[]> {
  return client.all<{ categoryId: number; amount: number }>(
    `SELECT category_id AS categoryId, SUM(spend) AS amount
     FROM v_spend_rows
     WHERE workspace_id = $1 AND date >= $2 AND date <= $3 AND category_id IS NOT NULL
     GROUP BY category_id`,
    [workspaceId, from, to],
  );
}

export interface FlowTotal {
  flowType: FlowType;
  count: number;
  total: number;
}

/** Every row grouped by what it does. The parts must add up to the whole; the tests enforce it. */
export async function flowTotals(client: SqlClient, workspaceId: number): Promise<FlowTotal[]> {
  return client.all<FlowTotal>(
    `SELECT flow_type AS flowType, COUNT(*) AS count, COALESCE(SUM(charged_amount), 0) AS total
     FROM transactions WHERE workspace_id = $1 GROUP BY flow_type ORDER BY flow_type`,
    [workspaceId],
  );
}

/** Sum of every stored amount, the other side of the flowTotals invariant. */
export async function transactionsTotal(client: SqlClient, workspaceId: number): Promise<number> {
  const row = await client.get<{ total: number }>(
    `SELECT COALESCE(SUM(charged_amount), 0) AS total FROM transactions WHERE workspace_id = $1`,
    [workspaceId],
  );
  return row.total;
}
