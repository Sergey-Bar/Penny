import "server-only";

import { inWorkspace, type SqlClient, type SqlValue } from "@penny/db";
import { roundCents } from "@/lib/money";
import { ownerClause } from "@/server/lib/owner-scope";
import { addMonths, israelNoon, israelToday, toLocalISODate } from "@/server/lib/date-utils";

const num = (raw: unknown): number => Number(raw ?? 0);

/** Convert SQLite `?` placeholders from ownerClause to PostgreSQL `$n`, numbering from `start`. */
function pgPlaceholders(sql: string, start: number): string {
  let i = start;
  return sql.replace(/\?/g, () => `$${i++}`);
}

/** Account exclusions first, then the owner scope, matching the order the clauses appear in SQL. */
function queryFilters(
  alias: string,
  baseCount: number,
  excludeAccountNumbers: string[],
): { sql: string; params: SqlValue[] } {
  let sql = "";
  const params: SqlValue[] = [];
  if (excludeAccountNumbers.length) {
    const column = alias ? `${alias}.account_number` : "account_number";
    const marks = excludeAccountNumbers.map((account) => {
      params.push(account);
      return `$${baseCount + params.length}`;
    });
    sql += ` AND ${column} NOT IN (${marks.join(",")})`;
  }
  const owner = ownerClause(alias);
  if (owner.sql) {
    sql += pgPlaceholders(owner.sql, baseCount + params.length + 1);
    params.push(...owner.params);
  }
  return { sql, params };
}

export async function getPeriodTotalPg(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const f = queryFilters("", 3, excludeAccountNumbers);
    const row = await tx.get<{ total: string }>(
      `SELECT COALESCE(SUM(spend), 0)::text AS total
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date${f.sql}`,
      [workspaceId, from, to, ...f.params],
    );
    return roundCents(num(row?.total));
  });
}

export async function getPeriodCountPg(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const f = queryFilters("", 3, excludeAccountNumbers);
    const row = await tx.get<{ count: string }>(
      `SELECT COUNT(DISTINCT transaction_id)::text AS count
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date${f.sql}`,
      [workspaceId, from, to, ...f.params],
    );
    return num(row?.count);
  });
}

export async function getTopMerchantsPg(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
  limit = 10,
  excludeAccountNumbers: string[] = [],
): Promise<{ name: string; amount: number; count: number }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const f = queryFilters("", 3, excludeAccountNumbers);
    const rows = await tx.all<{ name: string; amount: string; count: string }>(
      `SELECT description AS name, SUM(spend)::text AS amount,
              COUNT(DISTINCT transaction_id)::text AS count
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date${f.sql}
        GROUP BY description
        ORDER BY SUM(spend) DESC
        LIMIT $${4 + f.params.length}`,
      [workspaceId, from, to, ...f.params, limit],
    );
    return rows.map((row) => ({
      name: row.name,
      amount: roundCents(num(row.amount)),
      count: num(row.count),
    }));
  });
}

export async function getMonthlySummaryPg(
  client: SqlClient,
  workspaceId: number,
  months: number,
  excludeAccountNumbers: string[] = [],
): Promise<{ month: string; amount: number }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const f = queryFilters("", 2, excludeAccountNumbers);
    const rows = await tx.all<{ month: string; amount: string }>(
      `SELECT to_char(date, 'YYYY-MM') AS month, SUM(spend)::text AS amount
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date${f.sql}
        GROUP BY month
        ORDER BY month ASC`,
      [workspaceId, addMonths(israelToday(), -months), ...f.params],
    );
    return rows.map((row) => ({ month: row.month, amount: roundCents(num(row.amount)) }));
  });
}

export async function getCategoryBreakdownPg(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<{ categoryId: number; name: string; color: string; amount: number; count: number }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const f = queryFilters("t", 3, excludeAccountNumbers);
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
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date${f.sql}
        GROUP BY t.category_id, c.name, c.color
        ORDER BY SUM(t.spend) DESC`,
      [workspaceId, from, to, ...f.params],
    );
    return rows.map((row) => ({
      categoryId: Number(row.categoryId),
      name: row.name,
      color: row.color,
      amount: roundCents(num(row.amount)),
      count: num(row.count),
    }));
  });
}

export async function getCategorySpendInRangePg(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<{ categoryId: number; amount: number; count: number }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const f = queryFilters("", 3, excludeAccountNumbers);
    const rows = await tx.all<{ categoryId: string; amount: string; count: string }>(
      `SELECT category_id::text AS "categoryId", SUM(spend)::text AS amount,
              COUNT(DISTINCT transaction_id)::text AS count
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
          AND category_id IS NOT NULL${f.sql}
        GROUP BY category_id`,
      [workspaceId, from, to, ...f.params],
    );
    return rows.map((row) => ({
      categoryId: Number(row.categoryId),
      amount: roundCents(num(row.amount)),
      count: num(row.count),
    }));
  });
}

export async function getTopMerchantPerCategoryPg(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<{ categoryId: number; merchant: string; amount: number }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const f = queryFilters("", 3, excludeAccountNumbers);
    const rows = await tx.all<{ categoryId: string; merchant: string; amount: string }>(
      `SELECT category_id::text AS "categoryId", description AS merchant, amount::text AS amount
         FROM (
           SELECT category_id, description, SUM(spend) AS amount,
                  ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY SUM(spend) DESC) AS rn
             FROM v_spend_rows
            WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
              AND category_id IS NOT NULL${f.sql}
            GROUP BY category_id, description
         ) ranked
        WHERE rn = 1`,
      [workspaceId, from, to, ...f.params],
    );
    return rows.map((row) => ({
      categoryId: Number(row.categoryId),
      merchant: row.merchant,
      amount: roundCents(num(row.amount)),
    }));
  });
}

export async function getUncategorizedSpendPg(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<{ spent: number; count: number }> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const f = queryFilters("", 3, excludeAccountNumbers);
    const row = await tx.get<{ spent: string; count: string }>(
      `SELECT COALESCE(SUM(spend), 0)::text AS spent,
              COUNT(DISTINCT transaction_id)::text AS count
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
          AND category_id IS NULL${f.sql}`,
      [workspaceId, from, to, ...f.params],
    );
    return { spent: roundCents(num(row?.spent)), count: num(row?.count) };
  });
}

export async function getAutoBudgetAveragePg(
  client: SqlClient,
  workspaceId: number,
  monthsBack = 3,
): Promise<{ categoryId: number; amount: number }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const now = israelNoon();
    const periods: { from: string; to: string }[] = [];
    for (let i = 1; i <= monthsBack; i++) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      periods.push({ from: toLocalISODate(start), to: toLocalISODate(end) });
    }
    const totals = new Map<number, number>();
    for (const period of periods) {
      const rows = await tx.all<{ categoryId: string; amount: string }>(
        `SELECT category_id::text AS "categoryId", SUM(spend)::text AS amount
           FROM v_spend_rows
          WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
            AND category_id IS NOT NULL
          GROUP BY category_id`,
        [workspaceId, period.from, period.to],
      );
      for (const row of rows) {
        const amount = roundCents(num(row.amount));
        if (amount <= 0) continue;
        const categoryId = Number(row.categoryId);
        totals.set(categoryId, (totals.get(categoryId) ?? 0) + amount);
      }
    }
    const periodCount = periods.length || 1;
    return [...totals].map(([categoryId, total]) => ({
      categoryId,
      amount: total / periodCount,
    }));
  });
}
