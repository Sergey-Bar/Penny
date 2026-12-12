import "server-only";

import { roundSums } from "@/lib/money";
import type { CategoryBreakdown, MerchantSummary, MonthlySummary } from "@/lib/types";
import { addMonths, israelToday } from "@/server/lib/date-utils";
import { ownerClause } from "@/server/lib/owner-scope";
import { getDb } from "../../index";
import { excludeAccounts } from "./shared";

export function getMonthlySummary(
  workspaceId: number,
  months: number,
  excludeAccountNumbers: string[] = [],
): MonthlySummary[] {
  const o = ownerClause();
  const x = excludeAccounts(excludeAccountNumbers);
  return roundSums(
    getDb()
      .prepare(
        `SELECT strftime('%Y-%m', date) as month,
              SUM(spend) as amount
       FROM v_spend_rows
       WHERE workspace_id = ?
         AND date >= ?${x.sql}${o.sql}
       GROUP BY month
       ORDER BY month ASC`,
      )
      .all(
        workspaceId,
        addMonths(israelToday(), -months),
        ...x.params,
        ...o.params,
      ) as MonthlySummary[],
    "amount",
  );
}

export function getTopMerchants(
  workspaceId: number,
  from: string,
  to: string,
  limit = 10,
  excludeAccountNumbers: string[] = [],
): MerchantSummary[] {
  const o = ownerClause();
  const x = excludeAccounts(excludeAccountNumbers);
  return roundSums(
    getDb()
      .prepare(
        `SELECT description as name,
              SUM(spend) as amount,
              COUNT(DISTINCT transaction_id) as count
       FROM v_spend_rows
       WHERE workspace_id = ? AND date >= ? AND date <= ?${x.sql}${o.sql}
       GROUP BY description
       ORDER BY amount DESC
       LIMIT ?`,
      )
      .all(workspaceId, from, to, ...x.params, ...o.params, limit) as MerchantSummary[],
    "amount",
  );
}

export function getCategoryBreakdown(
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): CategoryBreakdown[] {
  const o = ownerClause("t");
  const x = excludeAccounts(excludeAccountNumbers, "t.account_number");
  return roundSums(
    getDb()
      .prepare(
        `SELECT
         COALESCE(t.category_id, 0) as categoryId,
         COALESCE(c.name, 'Uncategorized') as name,
         COALESCE(c.color, '#B5B3AC') as color,
         SUM(t.spend) as amount,
         COUNT(DISTINCT t.transaction_id) as count
       FROM v_spend_rows t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.workspace_id = ? AND t.date >= ? AND t.date <= ?${x.sql}${o.sql}
       GROUP BY t.category_id
       ORDER BY amount DESC`,
      )
      .all(workspaceId, from, to, ...x.params, ...o.params) as CategoryBreakdown[],
    "amount",
  );
}

export interface CategorySpend {
  categoryId: number;
  amount: number;
  count: number;
}

export function getCategorySpendInRange(
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): CategorySpend[] {
  const o = ownerClause();
  const x = excludeAccounts(excludeAccountNumbers);
  return roundSums(
    getDb()
      .prepare(
        `SELECT category_id as categoryId,
              SUM(spend) as amount,
              COUNT(DISTINCT transaction_id) as count
       FROM v_spend_rows
       WHERE workspace_id = ? AND date >= ? AND date <= ? AND category_id IS NOT NULL${x.sql}${o.sql}
       GROUP BY category_id`,
      )
      .all(workspaceId, from, to, ...x.params, ...o.params) as CategorySpend[],
    "amount",
  );
}

export interface CategoryTopMerchant {
  categoryId: number;
  merchant: string;
  amount: number;
}

export function getTopMerchantPerCategory(
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): CategoryTopMerchant[] {
  const o = ownerClause();
  const x = excludeAccounts(excludeAccountNumbers);
  return roundSums(
    getDb()
      .prepare(
        `SELECT category_id as categoryId, description as merchant, amount
       FROM (
         SELECT category_id, description, SUM(spend) as amount,
                ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY SUM(spend) DESC) as rn
         FROM v_spend_rows
         WHERE workspace_id = ? AND date >= ? AND date <= ? AND category_id IS NOT NULL${x.sql}${o.sql}
         GROUP BY category_id, description
       )
       WHERE rn = 1`,
      )
      .all(workspaceId, from, to, ...x.params, ...o.params) as CategoryTopMerchant[],
    "amount",
  );
}

export interface DailySpendPoint {
  date: string;
  amount: number;
}

export function getCategorySpendByDay(
  workspaceId: number,
  categoryId: number,
  from: string,
  to: string,
): DailySpendPoint[] {
  return roundSums(
    getDb()
      .prepare(
        `WITH RECURSIVE days(d) AS (
         SELECT date(?)
         UNION ALL
         SELECT date(d, '+1 day') FROM days WHERE d < date(?)
       )
       SELECT days.d as date,
              COALESCE(SUM(t.spend), 0) as amount
       FROM days
       LEFT JOIN v_spend_rows t
         ON substr(t.date, 1, 10) = days.d
         AND t.workspace_id = ?
         AND t.category_id = ?
       GROUP BY days.d
       ORDER BY days.d ASC`,
      )
      .all(from, to, workspaceId, categoryId) as DailySpendPoint[],
    "amount",
  );
}

export interface TopMerchantForCategory {
  merchant: string;
  amount: number;
  count: number;
}

export function getTopMerchantsForCategory(
  workspaceId: number,
  categoryId: number,
  from: string,
  to: string,
  limit = 8,
): TopMerchantForCategory[] {
  return roundSums(
    getDb()
      .prepare(
        `SELECT description as merchant,
              SUM(spend) as amount,
              COUNT(DISTINCT transaction_id) as count
       FROM v_spend_rows
       WHERE workspace_id = ? AND category_id = ?
         AND date >= ? AND date <= ?
       GROUP BY description
       ORDER BY amount DESC
       LIMIT ?`,
      )
      .all(workspaceId, categoryId, from, to, limit) as TopMerchantForCategory[],
    "amount",
  );
}

export function getPeriodTotal(workspaceId: number, from: string, to: string): number {
  const o = ownerClause();
  const row = roundSums(
    getDb()
      .prepare(
        `SELECT COALESCE(SUM(spend), 0) as total
       FROM v_spend_rows
       WHERE workspace_id = ? AND date >= ? AND date <= ?${o.sql}`,
      )
      .get(workspaceId, from, to, ...o.params) as { total: number },
    "total",
  );
  return row.total;
}

export function getPeriodCount(workspaceId: number, from: string, to: string): number {
  const o = ownerClause();
  const row = getDb()
    .prepare(
      `SELECT COUNT(DISTINCT transaction_id) as count
       FROM v_spend_rows
       WHERE workspace_id = ? AND date >= ? AND date <= ?${o.sql}`,
    )
    .get(workspaceId, from, to, ...o.params) as { count: number };
  return row.count;
}
