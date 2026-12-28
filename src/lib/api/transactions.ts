import type { TransactionCard, TransactionWithCategory } from "../types";
import { ApiError, apiFetch, fetchJSON, friendlyError, jsonBody, jsonInit } from "./core";

export type TransactionKindFilter = "expense" | "income" | "transfer" | "all";
export type TransactionKind = "expense" | "income" | "transfer";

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

export function getTransactionsSummary(params: {
  from: string;
  to: string;
  credentialIds?: number[];
}) {
  const sp = new URLSearchParams({ from: params.from, to: params.to });
  if (params.credentialIds?.length) {
    for (const id of params.credentialIds) {
      sp.append("credentialIds", String(id));
    }
  }
  return fetchJSON<TransactionsSummary>(`/api/transactions/summary?${sp}`);
}

export function getTransactions(params: {
  from?: string;
  to?: string;
  search?: string;
  category?: number;
  categoryIds?: number[];
  sort?: string;
  order?: "asc" | "desc";
  limit?: number;
  offset?: number;
  kind?: TransactionKindFilter;
  provider?: string;
  credentialIds?: number[];
  /** Household member id or "shared": only that member's rows. */
  owner?: string;
  /** "1": only rows hidden from totals. */
  hidden?: string;
  /** One bank account or card, by its account number. */
  account?: string;
}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined) return;
    if ((key === "categoryIds" || key === "credentialIds") && Array.isArray(value)) {
      for (const id of value) searchParams.append(key, String(id));
      return;
    }
    searchParams.set(key, String(value));
  });
  return fetchJSON<{
    transactions: TransactionWithCategory[];
    total: number;
    dayTotals?: Record<string, number>;
  }>(`/api/transactions?${searchParams}`);
}

interface V3TransactionRow {
  id: number;
  date: string;
  description: string;
  memo: string | null;
  accountNumber: string;
  accountLabel: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categoryColor: string | null;
  chargedAmount: string;
  chargedCurrency: string | null;
  kind: string;
  flowType: string;
  owner: string | null;
  isExcluded: boolean;
  needsReview: boolean;
  provider: string;
  businessSharePct: number;
  card?: TransactionCard;
}

const V3_KIND: Record<string, "expense" | "income" | "transfer"> = {
  income: "income",
  transfer: "transfer",
};

function fromV3Transaction(row: V3TransactionRow): TransactionWithCategory {
  return {
    id: row.id,
    accountNumber: row.accountNumber,
    date: row.date,
    processedDate: row.date,
    originalAmount: Number(row.chargedAmount),
    originalCurrency: row.chargedCurrency ?? "ILS",
    chargedAmount: Number(row.chargedAmount),
    chargedCurrency: row.chargedCurrency,
    description: row.description,
    memo: row.memo,
    type: "normal",
    status: "completed",
    identifier: null,
    installmentNumber: null,
    installmentTotal: null,
    categoryId: row.categoryId,
    categorySource: null,
    aiConfidence: null,
    provider: row.provider,
    credentialId: null,
    accountLabel: row.accountLabel,
    syncRunId: 0,
    kind: V3_KIND[row.kind] ?? "expense",
    flowType: row.flowType,
    businessSharePct: row.businessSharePct,
    needsReview: row.needsReview,
    createdAt: row.date,
    updatedAt: row.date,
    categoryName: row.categoryName,
    categoryColor: row.categoryColor,
    isExcluded: row.isExcluded,
    owner: row.owner,
    tags: [],
    ...(row.card ? { card: row.card } : {}),
  };
}

export function getTransactionCards() {
  return fetchJSON<{ cards: TransactionCard[]; canEditCards: boolean }>(
    "/api/v3/transactions?includeCards=1",
  );
}

export function renameTransactionCard(card: TransactionCard, nickname: string) {
  return fetchJSON<{ success: true }>(
    `/api/v3/accounts/${card.id}`,
    jsonInit("PATCH", { nickname, previousNickname: card.nickname }),
  );
}

export function getTransactionsV3(params: {
  from?: string;
  to?: string;
  search?: string;
  category?: number;
  kind?: TransactionKindFilter;
  owner?: string;
  hidden?: string;
  account?: string;
  cardId?: number;
  includeCards?: "1";
  limit?: number;
  offset?: number;
}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined) return;
    if (key === "kind" && value === "all") return;
    searchParams.set(key, String(value));
  });
  return fetchJSON<{
    transactions: V3TransactionRow[];
    total: number;
    cards?: TransactionCard[];
    canEditCards?: boolean;
  }>(`/api/v3/transactions?${searchParams}`).then((response) => ({
    transactions: response.transactions.map(fromV3Transaction),
    total: response.total,
    dayTotals: undefined,
    cards: response.cards,
    canEditCards: response.canEditCards,
  }));
}

export function setTransactionKind(id: number, kind: TransactionKind) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind }),
  });
}

export function approveTransactionCategory(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approve: true }),
  });
}

export function setTransactionExcluded(id: number, excluded: boolean, alwaysForMerchant = false) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/${id}/exclude`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ excluded, alwaysForMerchant }),
  });
}

interface PaybackTxn {
  id: number;
  date: string;
  description: string;
  /** Signed as charged: an expense is negative, a payback credit positive. */
  amount: number;
}

interface PaybackLinkView {
  credit: PaybackTxn;
  expense: PaybackTxn;
}

export interface PaybackState {
  links: PaybackLinkView[];
  candidates: PaybackTxn[];
  /** How much of this expense earlier credits already covered. */
  coveredAbs: number;
}

/** The links touching a transaction, plus the rows near it that could still be paired with it. */
export function getPayback(id: number) {
  return fetchJSON<PaybackState>(`/api/transactions/${id}/payback`);
}

/** Pairs a credit with the expense it repays; either id may be the credit. */
export function linkPayback(id: number, targetId: number) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/${id}/payback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetId }),
  });
}

export function unlinkPayback(creditId: number) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/${creditId}/payback`, {
    method: "DELETE",
  });
}

export interface ExcludedMerchantRule {
  id: number;
  provider: string;
  merchantKey: string;
  createdAt: string;
}

export function listExcludedMerchants() {
  return fetchJSON<{ rules: ExcludedMerchantRule[] }>(`/api/excluded-merchants`);
}

export function deleteExcludedMerchantRule(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/excluded-merchants/${id}`, {
    method: "DELETE",
  });
}

export interface Receipt {
  id: number;
  transactionId: number;
  originalName: string;
  mime: string;
  size: number;
  uploadedAt: string;
}

export function getReceipts(transactionId: number) {
  return fetchJSON<{ receipts: Receipt[] }>(`/api/transactions/${transactionId}/receipts`);
}

export function uploadReceipt(transactionId: number, file: File) {
  const form = new FormData();
  form.set("file", file);
  return fetchJSON<Receipt>(`/api/transactions/${transactionId}/receipts`, {
    method: "POST",
    body: form,
  });
}

export function deleteReceipt(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/receipts/${id}`, { method: "DELETE" });
}

/** The stored receipt as a blob, so a non-default workspace opens the right one. */
export async function fetchReceipt(id: number) {
  const res = await apiFetch(`/api/receipts/${id}`);
  if (!res.ok)
    throw new ApiError(friendlyError(res.status, await res.text().catch(() => "")), res.status);
  return res.blob();
}

export function getReviewInbox() {
  return fetchJSON<{ transactions: TransactionWithCategory[]; total: number }>(
    "/api/transactions?needsReview=1&limit=200&sort=date&order=desc",
  );
}

export function unapproveTransaction(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approve: false }),
  });
}

export function rejectTransactionCategory(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reject: true }),
  });
}

// ---- Tags, owners, cash wallet ----

export function setTransactionTags(id: number, tags: string[]) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tags }),
  });
}

export function renameTag(from: string, to: string) {
  return fetchJSON<{ changed: number }>(`/api/transactions/tags`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from, to }),
  });
}

export function deleteTag(tag: string) {
  return fetchJSON<{ removed: number }>(`/api/transactions/tags?tag=${encodeURIComponent(tag)}`, {
    method: "DELETE",
  });
}

export function getCurrencies() {
  return fetchJSON<{
    base: string;
    baseRate: number | null;
    baseAsOf: string | null;
    currencies: {
      currency: string;
      transactions: number;
      assets: number;
      rate: number | null;
      asOf: string | null;
      change30d: number | null;
    }[];
  }>(`/api/currencies`);
}

export function getMerchants() {
  return fetchJSON<{
    merchants: { merchant: string; count: number; total: number; last: string }[];
  }>(`/api/transactions/merchants`);
}

export function setTransactionOwner(id: number, owner: string | null) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ owner }),
  });
}

export function getTagReport(tag?: string) {
  return fetchJSON<{
    tags: import("../tags").TagTotal[];
    breakdown: { category: string | null; total: number }[];
  }>(`/api/transactions/tags${tag ? `?tag=${encodeURIComponent(tag)}` : ""}`);
}

export function getOwners(from: string, to: string) {
  return fetchJSON<{
    accountOwners: import("../tags").AccountOwners;
    accounts: { accountNumber: string; label: string | null; provider: string }[];
    summary: import("../tags").OwnerSummary;
  }>(`/api/transactions/owners?from=${from}&to=${to}`);
}

export function setAccountOwner(accountNumber: string, owner: string | null) {
  return fetchJSON<{ accountOwners: import("../tags").AccountOwners }>(`/api/transactions/owners`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accountNumber, owner }),
  });
}

export function getCashWallet() {
  return fetchJSON<{ days: number; withdrawn: number; logged: number; balance: number }>(
    `/api/transactions/cash`,
  );
}

export function logCashExpense(amount: number, description: string) {
  return fetchJSON<{ id: number }>(`/api/transactions/cash`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amount, description }),
  });
}

export function deleteCashExpense(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/transactions/cash?id=${id}`, { method: "DELETE" });
}

export function editTransactions(input: {
  ids?: number[];
  categoryId?: number;
  remember?: boolean;
  splits?: { categoryId: number; amount: number }[];
  undo?: string;
}) {
  return fetchJSON<{ success: boolean; undoToken: string | null }>("/api/transactions/edit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

// ---- Manual transactions (add / edit / delete) ----

export type ManualTransactionInput = {
  kind?: "expense" | "income";
  amount?: number;
  date?: string;
  description?: string;
  categoryId?: number | null;
  account?: string;
  memo?: string | null;
  tags?: string[];
  owner?: string | null;
  excluded?: boolean;
  businessSharePct?: number;
};

export function createManualTransaction(input: ManualTransactionInput) {
  return fetchJSON<{ id: number }>("/api/transactions/manual", jsonInit("POST", input));
}
export function updateTransactionFields(id: number, input: ManualTransactionInput) {
  return fetchJSON<{ success: boolean }>(
    `/api/transactions/manual?id=${id}`,
    jsonInit("PATCH", input),
  );
}
export function deleteManualTransaction(id: number) {
  return fetchJSON<{ deleted: ManualTransactionInput }>(
    `/api/transactions/manual?id=${id}`,
    jsonInit("DELETE"),
  );
}

export function getShares(transactionId?: number) {
  return fetchJSON<{ shares: import("../expense-shares").ExpenseShare[] }>(
    transactionId != null ? `/api/transactions/${transactionId}/shares` : "/api/shares",
  );
}

export function addShare(transactionId: number, person: string, amount: number) {
  return fetchJSON<import("../expense-shares").ExpenseShare>(
    `/api/transactions/${transactionId}/shares`,
    jsonBody("POST", { person, amount }),
  );
}

export function setShareSettled(id: number, settled: boolean) {
  return fetchJSON<{ success: boolean }>(`/api/shares/${id}`, jsonBody("PATCH", { settled }));
}

export function settleSharePerson(person: string) {
  return fetchJSON<{ settled: number }>("/api/shares", jsonBody("POST", { settlePerson: person }));
}

export function deleteShare(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/shares/${id}`, { method: "DELETE" });
}

// Reconciliation: likely duplicates, stale pending rows, generic descriptions and hand-made recurring series.
export type ReconcileRow = import("@/server/finance/reconcile").DupRow;
export interface ReconcilePayload {
  pairs: { a: ReconcileRow; b: ReconcileRow; keepId: number }[];
  stale: { id: number; description: string; amount: number; date: string; account: string }[];
  days: number;
}
export function getReconcile(days: number) {
  return fetchJSON<ReconcilePayload>(`/api/transactions/reconcile?days=${days}`);
}
export function reconcileAction(
  body:
    | { action: "merge"; keepId: number; dropId: number }
    | { action: "dismiss" | "remove"; ids: number[] }
    | { action: "undo"; token: string },
) {
  return fetchJSON<{ undoToken: string | null }>(
    "/api/transactions/reconcile",
    jsonBody("POST", body),
  );
}
export function getGenericPatterns() {
  return fetchJSON<{ patterns: string[] }>("/api/transactions/generic");
}
export function setGenericPattern(pattern: string, remove = false) {
  return fetchJSON<{ pattern?: string }>(
    "/api/transactions/generic",
    jsonBody("POST", { pattern, remove }),
  );
}
