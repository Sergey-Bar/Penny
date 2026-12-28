import "server-only";

import { computeDedupHash } from "../../../lib/dedup";
import { BANK_PROVIDERS } from "@/lib/types";
import type { TransactionWithCategory } from "@/lib/types";
import { isTransactionSortField, TRANSACTION_SORT_SQL } from "@/lib/transaction-sort";
import { getDb } from "../../index";

export type TransactionKindFilter = "expense" | "income" | "transfer" | "all";

// Changing category or kind fires SQLite triggers that delete the row's allocations.
// A reconciled split can have a blank parent category and no manual source.
export const UNSPLIT_TRANSACTION = `NOT EXISTS (
  SELECT 1 FROM transaction_allocations WHERE transaction_id = transactions.id
)`;

export const AUTO_CATEGORY_ELIGIBLE = `category_source IS NOT 'user'
  AND deleted_at IS NULL AND is_excluded = 0 AND ${UNSPLIT_TRANSACTION}`;

/** A viewer's private accounts are removed from every aggregate, not just the row list. */
export function excludeAccounts(
  numbers: string[] | undefined,
  column = "account_number",
): { sql: string; params: string[] } {
  if (!numbers || numbers.length === 0) return { sql: "", params: [] };
  return {
    sql: ` AND ${column} NOT IN (${numbers.map(() => "?").join(",")})`,
    params: numbers,
  };
}

export interface RawTransaction {
  accountNumber: string;
  date: string;
  processedDate: string;
  originalAmount: number;
  originalCurrency: string;
  chargedAmount: number;
  chargedCurrency?: string;
  description: string;
  memo?: string;
  type: "normal" | "installments";
  status: "completed" | "pending";
  identifier?: string | number;
  installmentNumber?: number;
  installmentTotal?: number;
  excluded?: boolean;
}

export interface InsertResult {
  added: number;
  updated: number;
}

export function dedupHashFor(txn: RawTransaction, accountIdentity?: string | null): string {
  return computeDedupHash({
    accountNumber: txn.accountNumber,
    date: txn.date,
    originalAmount: txn.originalAmount,
    originalCurrency: txn.originalCurrency,
    description: txn.description,
    identifier: txn.identifier,
    installmentNumber: txn.installmentNumber,
    installmentTotal: txn.installmentTotal,
    accountIdentity,
  });
}

/** A card company is connected, so the bank's card bill is money that already arrives as charges. */
export function hasCardCredential(workspaceId: number): boolean {
  const cardProviders = BANK_PROVIDERS.filter((b) => b.kind === "card").map((b) => b.id);
  if (cardProviders.length === 0) return false;
  return (
    getDb()
      .prepare(
        `SELECT 1 FROM bank_credentials WHERE workspace_id = ? AND provider IN (${cardProviders.map(() => "?").join(",")}) LIMIT 1`,
      )
      .get(workspaceId, ...cardProviders) !== undefined
  );
}

export interface QueryParams {
  from?: string;
  to?: string;
  search?: string;
  category?: number;
  /**
   * Multi-id filter for parent-category aggregation. Takes precedence over
   * `category` when present and non-empty. Use it to fetch transactions
   * across all children of a parent category.
   */
  categoryIds?: number[];
  sort?: string;
  order?: "asc" | "desc";
  limit?: number;
  offset?: number;
  kind?: TransactionKindFilter;
  provider?: string;
  /** @deprecated Use credentialIds */
  credentialId?: number;
  credentialIds?: number[];
  /** Household member filter: rows this member owns, directly or through the account's default owner. */
  owner?: { id: string; accounts: string[] };
  /** Trash: only the rows hidden from totals, to bring back. */
  hiddenOnly?: boolean;
  /** Only one bank account or card (its account number), for the account page. */
  accountNumber?: string;
  /** Review inbox: flagged by AI, or an expense/income with no category yet. */
  needsReview?: boolean;
  /** Only rows carrying this tag. */
  tag?: string;
  /** Account numbers the viewer may not see (private or totals-only accounts). */
  excludeAccountNumbers?: string[];
}

export function appendCredentialIdsFilter(
  conditions: string[],
  values: (string | number)[],
  credentialIds: number[] | undefined,
  columnPrefix = "",
): void {
  if (!credentialIds || credentialIds.length === 0) return;
  const col = `${columnPrefix}credential_id`;
  const placeholders = credentialIds.map(() => "?").join(",");
  conditions.push(`${col} IN (${placeholders})`);
  for (const id of credentialIds) values.push(id);
}

export function resolveSortSql(sort: string | undefined): string {
  if (isTransactionSortField(sort)) {
    return TRANSACTION_SORT_SQL[sort];
  }
  return TRANSACTION_SORT_SQL.date;
}

const TRANSACTION_LIST_FROM = `
  FROM transactions t
  LEFT JOIN categories c ON t.category_id = c.id
  LEFT JOIN bank_credentials bc ON t.credential_id = bc.id`;

export const TRANSACTION_LIST_SELECT = `
  SELECT t.*, c.name AS category_name, c.color AS category_color,
         (SELECT json_group_array(json_object('categoryId', a.category_id, 'amount', a.amount_cents / 100.0)) FROM transaction_allocations a WHERE a.transaction_id = t.id ORDER BY a.position) AS allocations_json,
         bc.label AS account_label,
         (SELECT group_concat(tag, char(31)) FROM transaction_tags tt WHERE tt.transaction_id = t.id) AS tags_concat
  ${TRANSACTION_LIST_FROM}`;

interface TransactionRow {
  allocations_json?: string;
  id: number;
  account_number: string;
  date: string;
  processed_date: string;
  original_amount: number;
  original_currency: string;
  charged_amount: number;
  charged_currency: string | null;
  description: string;
  memo: string | null;
  type: string;
  status: string;
  identifier: string | null;
  installment_number: number | null;
  installment_total: number | null;
  category_id: number | null;
  category_source: string | null;
  category_origin?: string | null;
  category_confidence?: number | null;
  ai_confidence: number | null;
  provider: string;
  credential_id: number | null;
  sync_run_id: number;
  kind: string;
  business_share_pct: number;
  needs_review: number;
  is_excluded: number;
  owner?: string | null;
  tags_concat?: string | null;
  created_at: string;
  updated_at: string;
  category_name?: string | null;
  category_color?: string | null;
  account_label?: string | null;
}

export function mapTransactionRow(row: unknown): TransactionWithCategory {
  const r = row as TransactionRow;
  return {
    id: r.id,
    accountNumber: r.account_number,
    date: r.date,
    processedDate: r.processed_date,
    originalAmount: r.original_amount,
    originalCurrency: r.original_currency,
    chargedAmount: r.charged_amount,
    chargedCurrency: r.charged_currency,
    description: r.description,
    memo: r.memo,
    type: r.type as "normal" | "installments",
    status: r.status as "completed" | "pending",
    identifier: r.identifier,
    installmentNumber: r.installment_number,
    installmentTotal: r.installment_total,
    categoryId: r.category_id,
    categorySource: r.category_source as "ai" | "user" | null,
    categoryOrigin: r.category_origin ?? null,
    categoryConfidence: r.category_confidence ?? null,
    aiConfidence: r.ai_confidence,
    provider: r.provider,
    credentialId: r.credential_id ?? null,
    accountLabel: r.account_label ?? null,
    syncRunId: r.sync_run_id,
    kind: r.kind as "expense" | "income" | "transfer",
    businessSharePct: r.business_share_pct ?? 0,
    needsReview: r.needs_review === 1,
    isExcluded: r.is_excluded === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    allocations: JSON.parse(String(r.allocations_json ?? "[]")),
    categoryName: r.category_name ?? null,
    categoryColor: r.category_color ?? null,
    owner: r.owner ?? null,
    tags: r.tags_concat ? r.tags_concat.split("\u001f") : [],
  };
}
