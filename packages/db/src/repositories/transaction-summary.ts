import { withWorkspace, type SqlClient, type SqlValue } from "../client";

export interface SummaryAllocations {
  categoryId: number | null;
  amount: number;
}

export interface SummaryTransaction {
  id: number;
  accountNumber: string;
  date: string;
  processedDate: string;
  originalAmount: number;
  originalCurrency: string;
  chargedAmount: number;
  chargedCurrency: string | null;
  description: string;
  memo: string | null;
  type: string;
  status: string;
  identifier: string | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  categoryId: number | null;
  categorySource: string | null;
  categoryOrigin: string | null;
  categoryConfidence: number | null;
  aiConfidence: number | null;
  provider: string;
  credentialId: number | null;
  accountLabel: string | null;
  syncRunId: number;
  kind: string;
  businessSharePct: number;
  needsReview: boolean;
  isExcluded: boolean;
  createdAt: string;
  updatedAt: string;
  allocations: SummaryAllocations[];
  categoryName: string | null;
  categoryColor: string | null;
  owner: string | null;
  tags: string[];
}

export interface TransactionsSummary {
  income: { total: number; count: number; largest: SummaryTransaction | null };
  expense: { total: number; count: number; largest: SummaryTransaction | null };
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
const num = (value: unknown): number | null =>
  value == null || value === "" ? null : Number(value);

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

interface LargestRow extends Record<string, unknown> {
  id: string;
  account_number: string;
  date: string;
  processed_date: string;
  original_amount: string;
  original_currency: string;
  charged_amount: string;
  charged_currency: string | null;
  description: string;
  memo: string | null;
  type: string;
  status: string;
  identifier: string | null;
  installment_number: number | null;
  installment_total: number | null;
  category_id: string | null;
  category_source: string | null;
  category_origin: string | null;
  category_confidence: string | null;
  ai_confidence: number | null;
  provider: string;
  credential_id: string | null;
  account_label: string | null;
  sync_run_id: string;
  kind: string;
  business_share_pct: number;
  needs_review: boolean;
  is_excluded: boolean;
  created_at: string;
  updated_at: string;
  allocations_json: string | null;
  category_name: string | null;
  category_color: string | null;
  owner: string | null;
  tags_concat: string | null;
}

const LARGEST_SELECT = `
  SELECT t.id::text AS id, t.account_number, t.date::text AS date,
         t.processed_date::text AS processed_date, t.original_amount::text AS original_amount,
         t.original_currency, t.charged_amount::text AS charged_amount, t.charged_currency,
         t.description, t.memo, t.type, t.status, t.identifier, t.installment_number,
         t.installment_total, t.category_id::text AS category_id, t.category_source,
         t.category_origin, t.category_confidence::text AS category_confidence,
         t.ai_confidence, t.provider, t.credential_id::text AS credential_id,
         t.sync_run_id::text AS sync_run_id, t.kind, t.business_share_pct, t.needs_review,
         t.is_excluded, t.created_at::text AS created_at, t.updated_at::text AS updated_at,
         c.name AS category_name, c.color AS category_color, bc.label AS account_label,
         (SELECT jsonb_agg(jsonb_build_object('categoryId', a.category_id, 'amount', a.amount_cents / 100.0) ORDER BY a.position)
            FROM transaction_allocations a WHERE a.transaction_id = t.id)::text AS allocations_json,
         (SELECT string_agg(tag, chr(31)) FROM transaction_tags tt WHERE tt.transaction_id = t.id) AS tags_concat
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    LEFT JOIN bank_credentials bc ON t.credential_id = bc.id`;

function mapLargest(row: LargestRow): SummaryTransaction {
  return {
    id: Number(row.id),
    accountNumber: row.account_number,
    date: row.date,
    processedDate: row.processed_date,
    originalAmount: Number(row.original_amount),
    originalCurrency: row.original_currency,
    chargedAmount: Number(row.charged_amount),
    chargedCurrency: row.charged_currency,
    description: row.description,
    memo: row.memo,
    type: row.type,
    status: row.status,
    identifier: row.identifier,
    installmentNumber: num(row.installment_number),
    installmentTotal: num(row.installment_total),
    categoryId: num(row.category_id),
    categorySource: row.category_source,
    categoryOrigin: row.category_origin ?? null,
    categoryConfidence: num(row.category_confidence),
    aiConfidence: num(row.ai_confidence),
    provider: row.provider,
    credentialId: num(row.credential_id),
    accountLabel: row.account_label ?? null,
    syncRunId: Number(row.sync_run_id),
    kind: row.kind,
    businessSharePct: row.business_share_pct ?? 0,
    needsReview: row.needs_review === true,
    isExcluded: row.is_excluded === true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    allocations: JSON.parse(row.allocations_json ?? "[]") as SummaryAllocations[],
    categoryName: row.category_name ?? null,
    categoryColor: row.category_color ?? null,
    owner: row.owner ?? null,
    tags: row.tags_concat ? row.tags_concat.split("\u001f") : [],
  };
}

async function pickLargest(
  tx: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  kind: "income" | "expense",
  paramsIn: TransactionsSummaryParams,
): Promise<SummaryTransaction | null> {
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
  const row = await tx.get<LargestRow>(
    `${LARGEST_SELECT}
      WHERE ${conditions.join(" AND ")}
      ORDER BY ABS(t.charged_amount) DESC, t.id DESC
      LIMIT 1`,
    params,
  );
  return row ? mapLargest(row) : null;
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
