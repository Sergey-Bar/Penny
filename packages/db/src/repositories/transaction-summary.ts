import { withWorkspace, type SqlClient, type SqlValue } from "../client";
import {
  TRANSACTION_ROW_SELECT,
  mapTransactionRow,
  type TransactionDetail,
  type TransactionDetailRow,
} from "./transaction-row";

export type {
  TransactionAllocations as SummaryAllocations,
  TransactionDetail as SummaryTransaction,
} from "./transaction-row";

export interface TransactionsSummary {
  income: { total: number; count: number; largest: TransactionDetail | null };
  expense: { total: number; count: number; largest: TransactionDetail | null };
  net: number;
  topMerchants: { description: string; total: number; count: number }[];
  pendingReviewCount: number;
}

export interface TransactionsSummaryParams {
  credentialIds?: number[];
  excludeAccountNumbers?: string[];
}

export interface MerchantRow {
  merchant: string;
  count: number;
  total: number;
  last: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function appendFilters(
  conditions: string[],
  params: SqlValue[],
  prefix: string,
  paramsIn: TransactionsSummaryParams,
): void {
  const credentialIds = paramsIn.credentialIds ?? [];
  if (credentialIds.length > 0) {
    const placeholders = credentialIds.map((id) => {
      params.push(id);
      return `$${params.length}`;
    });
    conditions.push(`${prefix}credential_id IN (${placeholders.join(",")})`);
  }
  const excluded = paramsIn.excludeAccountNumbers ?? [];
  if (excluded.length > 0) {
    const placeholders = excluded.map((account) => {
      params.push(account);
      return `$${params.length}`;
    });
    conditions.push(`${prefix}account_number NOT IN (${placeholders.join(",")})`);
  }
}

async function pickLargest(
  tx: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  kind: "income" | "expense",
  paramsIn: TransactionsSummaryParams,
): Promise<TransactionDetail | null> {
  const params: SqlValue[] = [workspaceId, from, to];
  const conditions = [
    "t.workspace_id = $1",
    "t.date >= $2::date",
    "t.date <= $3::date",
    "t.status = 'completed'",
    "NOT t.is_excluded",
    `t.kind = '${kind}'`,
  ];
  appendFilters(conditions, params, "t.", paramsIn);
  const row = await tx.get<TransactionDetailRow>(
    `${TRANSACTION_ROW_SELECT}
      WHERE ${conditions.join(" AND ")}
      ORDER BY ABS(t.charged_amount) DESC, t.id DESC
      LIMIT 1`,
    params,
  );
  return row ? mapTransactionRow(row) : null;
}

export async function getTransactionsSummary(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  paramsIn: TransactionsSummaryParams = {},
): Promise<TransactionsSummary> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const incomeParams: SqlValue[] = [workspaceId, from, to];
    const incomeConditions = ["workspace_id = $1", "date >= $2::date", "date <= $3::date"];
    appendFilters(incomeConditions, incomeParams, "", paramsIn);
    const incomeAgg = await tx.get<{ total: string; count: string }>(
      `SELECT COALESCE(SUM(personal_amount), 0)::text AS total, COUNT(*)::text AS count
         FROM v_income_rows WHERE ${incomeConditions.join(" AND ")}`,
      incomeParams,
    );

    const expenseParams: SqlValue[] = [workspaceId, from, to];
    const expenseConditions = ["workspace_id = $1", "date >= $2::date", "date <= $3::date"];
    appendFilters(expenseConditions, expenseParams, "", paramsIn);
    const expenseAgg = await tx.get<{ total: string; count: string }>(
      `SELECT COALESCE(SUM(spend), 0)::text AS total, COUNT(DISTINCT transaction_id)::text AS count
         FROM v_spend_rows WHERE ${expenseConditions.join(" AND ")}`,
      expenseParams,
    );

    const topMerchants = (
      await tx.all<{ description: string; total: string; count: string }>(
        `SELECT description, SUM(spend)::text AS total, COUNT(DISTINCT transaction_id)::text AS count
           FROM v_spend_rows
          WHERE ${expenseConditions.join(" AND ")}
          GROUP BY description
          ORDER BY SUM(spend) DESC
          LIMIT 5`,
        expenseParams,
      )
    ).map((row) => ({
      description: row.description,
      total: round2(Number(row.total)),
      count: Number(row.count),
    }));

    const baseParams: SqlValue[] = [workspaceId, from, to];
    const baseConditions = [
      "workspace_id = $1",
      "date >= $2::date",
      "date <= $3::date",
      "status = 'completed'",
      "NOT is_excluded",
      "deleted_at IS NULL",
    ];
    appendFilters(baseConditions, baseParams, "", paramsIn);
    const pendingReview = await tx.get<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM transactions
        WHERE ${baseConditions.join(" AND ")} AND needs_review
          AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'`,
      baseParams,
    );

    const incomeTotal = round2(Number(incomeAgg?.total ?? 0));
    const expenseTotal = round2(Number(expenseAgg?.total ?? 0));
    return {
      income: {
        total: incomeTotal,
        count: Number(incomeAgg?.count ?? 0),
        largest: await pickLargest(tx, workspaceId, from, to, "income", paramsIn),
      },
      expense: {
        total: expenseTotal,
        count: Number(expenseAgg?.count ?? 0),
        largest: await pickLargest(tx, workspaceId, from, to, "expense", paramsIn),
      },
      net: round2(incomeTotal - expenseTotal),
      topMerchants,
      pendingReviewCount: Number(pendingReview?.count ?? 0),
    };
  });
}

/** Every merchant with how often and how much, for Settings > Payees. */
export async function getMerchantRows(
  client: SqlClient,
  workspaceId: string,
): Promise<MerchantRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ merchant: string; count: string; total: string; last: string }>(
      `SELECT description AS merchant, COUNT(*)::text AS count,
              ROUND(SUM(personal_amount), 2)::text AS total, MAX(date)::text AS last
         FROM transactions
        WHERE workspace_id = $1 AND NOT is_excluded AND kind <> 'transfer'
        GROUP BY description
        ORDER BY COUNT(*) DESC, description COLLATE "C"
        LIMIT 1000`,
      [workspaceId],
    );
    return rows.map((row) => ({
      merchant: row.merchant,
      count: Number(row.count),
      total: Number(row.total),
      last: row.last,
    }));
  });
}
