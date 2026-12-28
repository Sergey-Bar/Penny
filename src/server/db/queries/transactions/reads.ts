import "server-only";

import { SHEKEL_CODES } from "@/lib/transaction-totals";
import { roundSums } from "@/lib/money";
import type { TransactionWithCategory } from "@/lib/types";
import { ownerClause } from "@/server/lib/owner-scope";
import { getDb } from "../../index";
import {
  AUTO_CATEGORY_ELIGIBLE,
  TRANSACTION_LIST_SELECT,
  appendCredentialIdsFilter,
  excludeAccounts,
  mapTransactionRow,
  resolveSortSql,
  type QueryParams,
} from "./shared";

// SQLite compares the bound decimal text with the numeric charge column.
// Plain numbers also retain legacy description and memo matches.
function amountSearch(input: string) {
  const value = input
    .replace(/[\u200e\u200f\u2066-\u2069]/g, "")
    .replace("−", "-")
    .trim();
  if (value.length > 48) return;
  const m = /^(=)?\s*([+-]?)\s*(₪?)\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s*(₪?)$/.exec(value);
  if (!m || (m[3] && m[6])) return;
  const amount = m[4].replaceAll(",", "") + (m[5] ?? "");
  const ils = !!(m[3] || m[6]);
  const billed = `UPPER(COALESCE(NULLIF(TRIM(t.charged_currency, char(9,10,13,32,160,8206,8207)), ''), TRIM(t.original_currency, char(9,10,13,32,160,8206,8207))))`;
  const comparison = m[2] ? "t.charged_amount = ?" : "t.charged_amount IN (?,?)";
  return {
    only: !!(m[1] || m[2] || ils),
    sql: ils
      ? `(${comparison} AND ${billed} IN (${SHEKEL_CODES.map(() => "?").join(",")}))`
      : comparison,
    values: [...(m[2] ? [m[2] + amount] : [amount, "-" + amount]), ...(ils ? SHEKEL_CODES : [])],
  };
}

export function queryTransactions(
  workspaceId: number,
  params: QueryParams,
): {
  transactions: TransactionWithCategory[];
  total: number;
  dayTotals?: Record<string, number>;
} {
  const db = getDb();
  const conditions: string[] = ["t.workspace_id = ?", "t.deleted_at IS NULL"];
  const values: (string | number)[] = [workspaceId];
  if (params.excludeAccountNumbers && params.excludeAccountNumbers.length > 0) {
    conditions.push(
      `t.account_number NOT IN (${params.excludeAccountNumbers.map(() => "?").join(",")})`,
    );
    values.push(...params.excludeAccountNumbers);
  }
  if (params.from) {
    conditions.push("t.date >= ?");
    values.push(params.from);
  }
  if (params.to) {
    conditions.push("t.date <= ?");
    values.push(params.to);
  }
  if (params.search) {
    // A literal % or _ typed into the search box must not behave as a wildcard.
    const escaped = params.search.replace(/[\\%_]/g, (c) => `\\${c}`);
    const amount = amountSearch(params.search);
    const alternatives: string[] = [];
    if (!amount?.only) {
      alternatives.push("t.description LIKE ? ESCAPE '\\' OR t.memo LIKE ? ESCAPE '\\'");
      values.push(`%${escaped}%`, `%${escaped}%`);
    }
    if (amount) {
      alternatives.push(amount.sql);
      values.push(...amount.values);
    }
    conditions.push("(" + alternatives.join(" OR ") + ")");
  }
  if (params.categoryIds && params.categoryIds.length > 0) {
    const placeholders = params.categoryIds.map(() => "?").join(",");
    conditions.push(
      `EXISTS (SELECT 1 FROM category_transactions ct WHERE ct.id=t.id AND COALESCE(ct.category_id,0) IN (${placeholders}))`,
    );
    for (const cid of params.categoryIds) values.push(cid);
  } else if (params.category !== undefined) {
    conditions.push(
      "EXISTS (SELECT 1 FROM category_transactions ct WHERE ct.id=t.id AND COALESCE(ct.category_id,0) = ?)",
    );
    values.push(params.category);
  }
  // Group by kind, not by sign: a refund is a positive amount with kind='expense' and
  // would otherwise show up under the income filter.
  if (params.kind && params.kind !== "all") {
    conditions.push("t.kind = ?");
    values.push(params.kind);
  }
  if (params.provider) {
    conditions.push("t.provider = ?");
    values.push(params.provider);
  }
  const credentialIds =
    params.credentialIds && params.credentialIds.length > 0
      ? params.credentialIds
      : params.credentialId != null
        ? [params.credentialId]
        : undefined;
  appendCredentialIdsFilter(conditions, values, credentialIds, "t.");
  if (params.needsReview) {
    // Hidden rows are out of every total, so asking to categorize them is noise.
    conditions.push(
      "t.is_excluded = 0 AND (t.needs_review = 1 OR (t.category_id IS NULL AND t.kind != 'transfer'))",
    );
  }
  if (params.tag) {
    conditions.push(
      "EXISTS (SELECT 1 FROM transaction_tags tt WHERE tt.transaction_id = t.id AND tt.tag = ?)",
    );
    values.push(params.tag);
  }
  if (params.hiddenOnly) conditions.push("t.is_excluded = 1");
  if (params.accountNumber) {
    conditions.push("t.account_number = ?");
    values.push(params.accountNumber);
  }
  if (params.owner) {
    // The row's own owner wins; with none set, the account's default owner decides (same rule as effectiveOwner).
    const accounts = params.owner.accounts;
    conditions.push(
      `(t.owner = ? OR (t.owner IS NULL AND t.account_number IN (${accounts.map(() => "?").join(",") || "NULL"})))`,
    );
    values.push(params.owner.id, ...accounts);
  }

  const where = `WHERE ${conditions.join(" AND ")}`;

  const sortSql = resolveSortSql(params.sort);
  const sortOrder = params.order === "asc" ? "ASC" : "DESC";
  // "limit=abc" from a hand-edited URL used to reach SQLite as NaN and throw a 500.
  const rawLimit = params.limit;
  const limit =
    rawLimit != null && Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200)
      : 50;
  const rawOffset = params.offset;
  const offset =
    rawOffset != null && Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0;

  const countRow = db
    .prepare(`SELECT COUNT(*) as total FROM transactions t ${where}`)
    .get(...values) as { total: number };

  const rows = db
    .prepare(
      `${TRANSACTION_LIST_SELECT}
       ${where}
       ORDER BY ${sortSql} ${sortOrder}, t.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...values, limit, offset);

  const result: {
    transactions: TransactionWithCategory[];
    total: number;
    dayTotals?: Record<string, number>;
  } = {
    transactions: rows.map(mapTransactionRow),
    total: countRow.total,
  };
  if (params.withDayTotals) {
    // Net per day over every row matching the filters, so a day split across two pages shows the
    // same total on both pages. Excluded rows and transfers stay out, matching the day header.
    const dayRows = db
      .prepare(
        `SELECT substr(t.date, 1, 10) AS date,
                COALESCE(SUM(CASE WHEN t.is_excluded = 0 AND t.kind != 'transfer' THEN t.charged_amount ELSE 0 END), 0) AS net
           FROM transactions t ${where}
          GROUP BY substr(t.date, 1, 10)`,
      )
      .all(...values) as { date: string; net: number }[];
    result.dayTotals = Object.fromEntries(
      dayRows.map((row) => [row.date, Math.round((Number(row.net) || 0) * 100) / 100]),
    );
  }
  return result;
}

/** Spend in the range that has no category yet, so the budget screen can show it instead of dropping it. */
export function getUncategorizedSpend(
  workspaceId: number,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): { spent: number; count: number } {
  const o = ownerClause();
  const x = excludeAccounts(excludeAccountNumbers);
  const row = roundSums(
    getDb()
      .prepare(
        `SELECT COALESCE(SUM(spend), 0) as spent, COUNT(DISTINCT transaction_id) as count
       FROM v_spend_rows
       WHERE workspace_id = ? AND date >= ? AND date <= ? AND category_id IS NULL${x.sql}${o.sql}`,
      )
      .get(workspaceId, from, to, ...x.params, ...o.params) as { spent: number; count: number },
    "spent",
  );
  return { spent: row.spent, count: row.count };
}

export function getUncategorizedTransactionIds(workspaceId: number): number[] {
  const rows = getDb()
    .prepare(
      `SELECT id FROM transactions
       WHERE workspace_id = ? AND category_id IS NULL AND kind != 'transfer'
         AND ${AUTO_CATEGORY_ELIGIBLE}
         AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'
       ORDER BY date DESC`,
    )
    .all(workspaceId) as { id: number }[];
  return rows.map((r) => r.id);
}

export function getUncategorizedIdsByKind(
  workspaceId: number,
  kind: "expense" | "income",
): number[] {
  const rows = getDb()
    .prepare(
      `SELECT id FROM transactions
       WHERE workspace_id = ? AND category_id IS NULL AND kind = ?
         AND ${AUTO_CATEGORY_ELIGIBLE}
         AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'
       ORDER BY date DESC`,
    )
    .all(workspaceId, kind) as { id: number }[];
  return rows.map((r) => r.id);
}

export interface TransactionsSummary {
  income: {
    total: number;
    count: number;
    largest: TransactionWithCategory | null;
  };
  expense: {
    total: number;
    count: number;
    largest: TransactionWithCategory | null;
  };
  net: number;
  topMerchants: { description: string; total: number; count: number }[];
  pendingReviewCount: number;
}

export interface TransactionsSummaryParams {
  /** @deprecated Use credentialIds */
  credentialId?: number;
  credentialIds?: number[];
  /** Account numbers hidden from the viewer entirely (private accounts). */
  excludeAccountNumbers?: string[];
}

export function getTransactionsSummary(
  workspaceId: number,
  from: string,
  to: string,
  params: TransactionsSummaryParams = {},
): TransactionsSummary {
  const db = getDb();
  const baseConditions = [
    "workspace_id = ?",
    "date >= ?",
    "date <= ?",
    "status = 'completed'",
    "is_excluded = 0",
    "deleted_at IS NULL",
  ];
  const baseValues: (string | number)[] = [workspaceId, from, to];
  const summaryCredentialIds =
    params.credentialIds && params.credentialIds.length > 0
      ? params.credentialIds
      : params.credentialId != null
        ? [params.credentialId]
        : undefined;
  appendCredentialIdsFilter(baseConditions, baseValues, summaryCredentialIds);
  const excludedAccounts = params.excludeAccountNumbers ?? [];
  const appendExcluded = (conditions: string[], values: (string | number)[], prefix = "") => {
    if (excludedAccounts.length === 0) return;
    conditions.push(
      `${prefix}account_number NOT IN (${excludedAccounts.map(() => "?").join(",")})`,
    );
    values.push(...excludedAccounts);
  };
  appendExcluded(baseConditions, baseValues);
  const baseWhere = baseConditions.join(" AND ");

  // Group by kind, not by sign: a refund is a positive amount with kind='expense' and must reduce
  // spending instead of counting as income. The normalized views also exclude deleted rows,
  // foreign-currency units and double-counted allocations, and use the household's personal share.
  const incomeConditions = ["workspace_id = ?", "date >= ?", "date <= ?"];
  const incomeValues: (string | number)[] = [workspaceId, from, to];
  appendCredentialIdsFilter(incomeConditions, incomeValues, summaryCredentialIds);
  appendExcluded(incomeConditions, incomeValues);
  const incomeAgg = roundSums(
    db
      .prepare(
        `SELECT COALESCE(SUM(personal_amount), 0) as total, COUNT(*) as count
       FROM v_income_rows
       WHERE ${incomeConditions.join(" AND ")}`,
      )
      .get(...incomeValues) as { total: number; count: number },
    "total",
  );

  const expenseConditions = ["workspace_id = ?", "date >= ?", "date <= ?"];
  const expenseValues: (string | number)[] = [workspaceId, from, to];
  appendCredentialIdsFilter(expenseConditions, expenseValues, summaryCredentialIds);
  appendExcluded(expenseConditions, expenseValues);
  const expenseAgg = roundSums(
    db
      .prepare(
        `SELECT COALESCE(SUM(spend), 0) as total, COUNT(DISTINCT transaction_id) as count
       FROM v_spend_rows
       WHERE ${expenseConditions.join(" AND ")}`,
      )
      .get(...expenseValues) as { total: number; count: number },
    "total",
  );

  const pickLargest = (sign: "income" | "expense"): TransactionWithCategory | null => {
    const kind = sign === "income" ? "income" : "expense";
    const tConditions = [
      "t.workspace_id = ?",
      "t.date >= ?",
      "t.date <= ?",
      "t.status = 'completed'",
      "t.is_excluded = 0",
      `t.kind = '${kind}'`,
    ];
    const tValues: (string | number)[] = [workspaceId, from, to];
    appendCredentialIdsFilter(tConditions, tValues, summaryCredentialIds, "t.");
    appendExcluded(tConditions, tValues, "t.");
    const row = db
      .prepare(
        `${TRANSACTION_LIST_SELECT}
         WHERE ${tConditions.join(" AND ")}
         ORDER BY ABS(t.charged_amount) DESC, t.id DESC
         LIMIT 1`,
      )
      .get(...tValues);
    return row ? mapTransactionRow(row) : null;
  };

  const topMerchantsRows = roundSums(
    db
      .prepare(
        `SELECT description,
              SUM(spend) as total,
              COUNT(DISTINCT transaction_id) as count
       FROM v_spend_rows
       WHERE ${expenseConditions.join(" AND ")}
       GROUP BY description
       ORDER BY total DESC
       LIMIT 5`,
      )
      .all(...expenseValues) as { description: string; total: number; count: number }[],
    "total",
  );

  const pendingReview = db
    .prepare(
      `SELECT COUNT(*) as count
       FROM transactions
       WHERE ${baseWhere} AND needs_review = 1
         AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'`,
    )
    .get(...baseValues) as { count: number };

  return {
    income: {
      total: incomeAgg.total,
      count: incomeAgg.count,
      largest: pickLargest("income"),
    },
    expense: {
      total: expenseAgg.total,
      count: expenseAgg.count,
      largest: pickLargest("expense"),
    },
    net: incomeAgg.total - expenseAgg.total,
    topMerchants: topMerchantsRows,
    pendingReviewCount: pendingReview.count,
  };
}
