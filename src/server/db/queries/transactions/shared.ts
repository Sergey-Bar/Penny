import "server-only";

import { computeDedupHash } from "../../../lib/dedup";
import { BANK_PROVIDERS } from "@/lib/types";
import type { TransactionWithCategory } from "@/lib/types";
import { isTransactionSortField, TRANSACTION_SORT_SQL } from "@/lib/transaction-sort";
import type { Account } from "@/lib/types";
import { getDb } from "../../index";
import {
  accountKindForProvider,
  normalizeAccountAlias,
  slugifyAccount,
  type CreateAccountInput,
  type ResolveAccountInput,
  type ResolvedAccount,
} from "../accounts";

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
  /** Include net totals per day over the whole filtered range (not just the requested page). */
  withDayTotals?: boolean;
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
  destination_id?: number | null;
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
    destinationId: r.destination_id ?? null,
    tags: r.tags_concat ? r.tags_concat.split("\u001f") : [],
  };
}

const LEGACY_ACCOUNT_COLUMNS =
  "id, workspace_id as workspaceId, provider, kind, number, label, currency, is_manual as isManual, archived, ownership_share_pct as ownershipSharePct, origin, card_charge_day as cardChargeDay, card_posting_days as cardPostingDays, created_at as createdAt, updated_at as updatedAt";

const LEGACY_ACCOUNT_COLUMNS_A =
  "a.id, a.workspace_id as workspaceId, a.provider, a.kind, a.number, a.label, a.currency, a.is_manual as isManual, a.archived, a.ownership_share_pct as ownershipSharePct, a.origin, a.card_charge_day as cardChargeDay, a.card_posting_days as cardPostingDays, a.created_at as createdAt, a.updated_at as updatedAt";

/** SQLite fallback used only when a legacy path runs without PostgreSQL configured. */
export function legacyGetAccountById(workspaceId: number, id: number): Account | null {
  return (
    (getDb()
      .prepare(`SELECT ${LEGACY_ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = ? AND id = ?`)
      .get(workspaceId, id) as Account | undefined) ?? null
  );
}

function legacyAccountsByNumber(
  workspaceId: number,
  provider: string,
  number: string,
  currency?: string | null,
): Account[] {
  const normalizedCurrency = currency?.trim().toUpperCase();
  return getDb()
    .prepare(
      `SELECT ${LEGACY_ACCOUNT_COLUMNS} FROM accounts
       WHERE workspace_id = ? AND provider = ? AND number = ?${normalizedCurrency ? " AND currency = ?" : ""}
       ORDER BY id`,
    )
    .all(
      workspaceId,
      provider,
      number,
      ...(normalizedCurrency ? [normalizedCurrency] : []),
    ) as Account[];
}

export function legacyGetAccountByNumber(
  workspaceId: number,
  provider: string,
  number: string,
  currency?: string | null,
): Account | null {
  const matches = legacyAccountsByNumber(workspaceId, provider, number, currency);
  return matches.length === 1 ? matches[0] : null;
}

function legacyAddAliases(workspaceId: number, accountId: number, aliases: string[]): void {
  const stmt = getDb().prepare(
    `INSERT OR IGNORE INTO account_aliases (workspace_id, account_id, alias, normalized_alias)
     VALUES (?, ?, ?, ?)`,
  );
  for (const alias of aliases) {
    const clean = alias.trim();
    const normalized = normalizeAccountAlias(clean);
    if (clean && normalized) stmt.run(workspaceId, accountId, clean, normalized);
  }
}

export function legacyCreateAccountResult(
  workspaceId: number,
  input: CreateAccountInput,
): { account: Account; created: boolean } {
  const provider = (input.provider ?? "file").trim() || "file";
  const kind = input.kind ?? accountKindForProvider(provider);
  const label = input.label.trim() || input.number || "חשבון";
  const number = (input.number ?? "").trim() || slugifyAccount(label);
  const currency = (input.currency ?? "ILS").trim().toUpperCase() || "ILS";
  const db = getDb();
  const existing = legacyGetAccountByNumber(workspaceId, provider, number, currency);
  const aliases = [
    ...(input.aliases ?? []),
    label,
    number,
    `${label} (${number})`,
    `${provider} (${number})`,
  ];
  if (existing) {
    legacyAddAliases(workspaceId, existing.id, aliases);
    return { account: existing, created: false };
  }
  db.prepare(
    `INSERT OR IGNORE INTO accounts (workspace_id, provider, kind, number, label, currency, is_manual)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(workspaceId, provider, kind, number, label, currency, input.isManual ? 1 : 0);
  const account =
    legacyGetAccountByNumber(workspaceId, provider, number, currency) ??
    (db
      .prepare(
        `SELECT ${LEGACY_ACCOUNT_COLUMNS} FROM accounts
         WHERE workspace_id = ? AND number = ? AND currency = ? ORDER BY id LIMIT 1`,
      )
      .get(workspaceId, number, currency) as Account | undefined);
  if (!account) throw new Error("failed to create account");
  legacyAddAliases(workspaceId, account.id, aliases);
  return { account: legacyGetAccountById(workspaceId, account.id) ?? account, created: true };
}

function legacyGetAccountByAlias(workspaceId: number, alias: string): Account | null {
  const normalized = normalizeAccountAlias(alias);
  if (!normalized) return null;
  return (
    (getDb()
      .prepare(
        `SELECT ${LEGACY_ACCOUNT_COLUMNS_A} FROM accounts a
         JOIN account_aliases al ON al.account_id = a.id AND al.workspace_id = a.workspace_id
         WHERE a.workspace_id = ? AND al.normalized_alias = ?`,
      )
      .get(workspaceId, normalized) as Account | undefined) ?? null
  );
}

function legacyLabelCandidates(
  workspaceId: number,
  label: string,
  filters: {
    provider: string | null;
    currency: string;
    kind: "bank" | "card" | "other" | null;
  },
): Account[] {
  const conditions = [
    "a.workspace_id = ?",
    "(a.label = ? COLLATE NOCASE OR al.normalized_alias = ?)",
  ];
  const params: (string | number)[] = [workspaceId, label, normalizeAccountAlias(label)];
  if (filters.provider) {
    conditions.push("a.provider = ?");
    params.push(filters.provider);
  }
  if (filters.currency) {
    conditions.push("a.currency = ?");
    params.push(filters.currency);
  }
  if (filters.kind) {
    conditions.push("a.kind = ?");
    params.push(filters.kind);
  }
  const rows = getDb()
    .prepare(
      `SELECT ${LEGACY_ACCOUNT_COLUMNS_A} FROM accounts a
       LEFT JOIN account_aliases al
         ON al.account_id = a.id AND al.workspace_id = a.workspace_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY a.id`,
    )
    .all(...params) as Account[];
  const matches = new Map<number, Account>();
  for (const account of rows) matches.set(account.id, account);
  return [...matches.values()];
}

const legacySimilarity = (a: string, b: string): number => {
  const na = normalizeAccountAlias(a);
  const nb = normalizeAccountAlias(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  const ta = new Set(na.split(" "));
  const tb = new Set(nb.split(" "));
  let shared = 0;
  for (const token of ta) if (tb.has(token)) shared++;
  return shared / (ta.size + tb.size - shared);
};

function legacyListAccounts(
  workspaceId: number,
  options: { includeArchived?: boolean } = {},
): Account[] {
  const where = options.includeArchived ? "" : " AND archived = 0";
  return getDb()
    .prepare(
      `SELECT ${LEGACY_ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = ?${where} ORDER BY kind, label`,
    )
    .all(workspaceId) as Account[];
}

export function legacyResolveAccount(
  workspaceId: number,
  input: ResolveAccountInput,
): ResolvedAccount | null {
  if (input.id != null) {
    const account = legacyGetAccountById(workspaceId, input.id);
    return account ? { account, created: false, ambiguous: false, candidates: [account] } : null;
  }
  const provider = (input.provider ?? "").trim();
  const number = (input.number ?? "").trim();
  const currency = (input.currency ?? "").trim().toUpperCase();
  const kind = input.kind ?? null;
  const crossProviderLookup =
    !provider || provider === "file" || provider === "cash" || provider === "manual";
  if (provider && number) {
    const exact = legacyAccountsByNumber(workspaceId, provider, number, currency);
    if (exact.length > 0)
      return { account: exact[0], created: false, ambiguous: exact.length > 1, candidates: exact };
  }
  if (number && crossProviderLookup) {
    const matches = getDb()
      .prepare(
        `SELECT ${LEGACY_ACCOUNT_COLUMNS} FROM accounts
         WHERE workspace_id = ? AND number = ?${currency ? " AND currency = ?" : ""}
         ORDER BY CASE WHEN provider = ? THEN 0 WHEN kind != 'other' THEN 1 ELSE 2 END, id`,
      )
      .all(
        ...(currency ? [workspaceId, number, currency, provider] : [workspaceId, number, provider]),
      ) as Account[];
    const hinted = matches.filter(
      (account) => (!kind || account.kind === kind) && (!provider || account.provider === provider),
    );
    if (hinted.length === 1)
      return { account: hinted[0], created: false, ambiguous: false, candidates: hinted };
    if (matches.length === 1)
      return { account: matches[0], created: false, ambiguous: false, candidates: matches };
    if (matches.length > 1)
      return {
        account: hinted[0] ?? matches[0],
        created: false,
        ambiguous: true,
        candidates: hinted.length > 0 ? hinted : matches,
      };
    const byAlias = legacyGetAccountByAlias(workspaceId, number);
    if (byAlias && (!currency || byAlias.currency === currency))
      return { account: byAlias, created: false, ambiguous: false, candidates: [byAlias] };
  }
  const label = (input.label ?? "").trim();
  if (label) {
    const candidates = legacyLabelCandidates(workspaceId, label, {
      provider: crossProviderLookup || !provider ? null : provider,
      currency,
      kind,
    });
    if (candidates.length === 1)
      return { account: candidates[0], created: false, ambiguous: false, candidates };
    if (candidates.length > 1)
      return { account: candidates[0], created: false, ambiguous: true, candidates };
  }
  const reference = crossProviderLookup ? label || number : "";
  if (reference) {
    const candidates = legacyListAccounts(workspaceId)
      .map((account) => ({
        account,
        score: Math.max(
          legacySimilarity(reference, account.label),
          legacySimilarity(reference, account.number),
        ),
      }))
      .filter(
        (c) =>
          c.score >= 0.85 &&
          (!currency || c.account.currency === currency) &&
          (!kind || c.account.kind === kind) &&
          (!provider || c.account.provider === provider),
      )
      .sort((a, b) => b.score - a.score)
      .map((c) => c.account);
    if (candidates.length > 0)
      return { account: candidates[0], created: false, ambiguous: true, candidates };
  }
  if (input.create === false) return null;
  const result = legacyCreateAccountResult(workspaceId, {
    provider: provider || "file",
    kind: input.kind ?? accountKindForProvider(provider || "file"),
    number: number || undefined,
    label: label || number || "חשבון חדש",
    currency: input.currency ?? "ILS",
  });
  return { account: result.account, created: result.created, ambiguous: false, candidates: [] };
}

export function legacyMarkAccountSynced(workspaceId: number, accountId: number): void {
  getDb()
    .prepare(
      "UPDATE accounts SET is_manual = 0, updated_at = datetime('now') WHERE workspace_id = ? AND id = ?",
    )
    .run(workspaceId, accountId);
}

export function legacyListCardCycles(
  workspaceId: number,
): Map<string, { chargeDay: number; postingDays: number }> {
  const rows = getDb()
    .prepare(
      `SELECT number, card_charge_day as chargeDay, card_posting_days as postingDays
         FROM accounts
        WHERE workspace_id = ? AND card_charge_day IS NOT NULL`,
    )
    .all(workspaceId) as { number: string; chargeDay: number; postingDays: number }[];
  return new Map(
    rows.map((row) => [
      row.number,
      { chargeDay: Number(row.chargeDay), postingDays: Number(row.postingDays) || 0 },
    ]),
  );
}
