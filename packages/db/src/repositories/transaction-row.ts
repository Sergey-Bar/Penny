export interface TransactionAllocations {
  categoryId: number | null;
  amount: number;
}

export interface TransactionDetail {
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
  destinationId: number | null;
  needsReview: boolean;
  isExcluded: boolean;
  createdAt: string;
  updatedAt: string;
  allocations: TransactionAllocations[];
  categoryName: string | null;
  categoryColor: string | null;
  owner: string | null;
  tags: string[];
}

export interface TransactionDetailRow extends Record<string, unknown> {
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
  business_share_pct: number | null;
  destination_id: string | null;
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

const num = (value: unknown): number | null =>
  value == null || value === "" ? null : Number(value);

export const TRANSACTION_ROW_SELECT = `
  SELECT t.id::text AS id, t.account_number, t.date::text AS date,
         t.processed_date::text AS processed_date, t.original_amount::text AS original_amount,
         t.original_currency, t.charged_amount::text AS charged_amount, t.charged_currency,
         t.description, t.memo, t.type, t.status, t.identifier, t.installment_number,
         t.installment_total, t.category_id::text AS category_id, t.category_source,
         t.category_origin, t.category_confidence::text AS category_confidence,
         t.ai_confidence, t.provider, t.credential_id::text AS credential_id,
         t.sync_run_id::text AS sync_run_id, t.kind, t.business_share_pct, t.destination_id::text AS destination_id, t.needs_review,
         t.is_excluded, t.created_at::text AS created_at, t.updated_at::text AS updated_at,
         t.owner, c.name AS category_name, c.color AS category_color, bc.label AS account_label,
         (SELECT jsonb_agg(jsonb_build_object('categoryId', a.category_id, 'amount', a.amount_cents / 100.0) ORDER BY a.position)
            FROM transaction_allocations a WHERE a.transaction_id = t.id)::text AS allocations_json,
         (SELECT string_agg(tag, chr(31)) FROM transaction_tags tt WHERE tt.transaction_id = t.id) AS tags_concat
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    LEFT JOIN bank_credentials bc ON t.credential_id = bc.id`;

export function mapTransactionRow(row: TransactionDetailRow): TransactionDetail {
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
    destinationId: row.destination_id == null ? null : Number(row.destination_id),
    needsReview: row.needs_review === true,
    isExcluded: row.is_excluded === true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    allocations: JSON.parse(row.allocations_json ?? "[]") as TransactionAllocations[],
    categoryName: row.category_name ?? null,
    categoryColor: row.category_color ?? null,
    owner: row.owner ?? null,
    tags: row.tags_concat ? row.tags_concat.split("\u001f") : [],
  };
}
