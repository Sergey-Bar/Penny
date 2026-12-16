import { fetchJSON } from "@/lib/api/core";
import { mutateWithOfflineQueue, type MutationResult } from "@/lib/offline";
import type { TransactionKindFilter } from "@/lib/api/transactions";
import type { Category, TransactionWithCategory } from "@/lib/types";
import { getActiveWorkspaceIdSync } from "@/lib/workspace-store";

export interface V3Today {
  asOf: string;
  accounts: {
    id: number;
    label: string;
    kind: string;
    currency: string;
    number: string;
    balance: string;
    asOf: string | null;
  }[];
  month: { from: string; to: string; income: string; expense: string; net: string };
  netWorth: string;
  budgetsTotal: string;
  goals: { target: string; saved: string; count: number };
}

function headers(): HeadersInit {
  return { "x-workspace-id": String(getActiveWorkspaceIdSync() ?? 1) };
}

export function getV3Today() {
  return fetchJSON<V3Today>("/api/v3/today", { headers: headers() });
}

export function getV3Categories() {
  return fetchJSON<Category[]>("/api/v3/categories", { headers: headers() });
}

const V3_KIND: Record<string, "expense" | "income" | "transfer"> = {
  income: "income",
  transfer: "transfer",
};

interface V3Transaction {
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
}

export async function getV3Transactions(params: {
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
  owner?: string;
  hidden?: string;
  account?: string;
}): Promise<{ transactions: TransactionWithCategory[]; total: number }> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) query.append(key, String(item));
    } else {
      query.set(key, String(value));
    }
  }
  const response = await fetchJSON<{ transactions: V3Transaction[]; total: number }>(
    `/api/v3/transactions?${query}`,
    { headers: headers() },
  );
  return {
    total: response.total,
    transactions: response.transactions.map((row) => ({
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
      businessSharePct: row.businessSharePct,
      needsReview: row.needsReview,
      createdAt: row.date,
      updatedAt: row.date,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      isExcluded: row.isExcluded,
      owner: row.owner,
      tags: [],
    })),
  };
}

export function setV3TransactionCategory(
  id: number,
  categoryId: number,
): Promise<MutationResult<{ success: boolean }>> {
  return mutateWithOfflineQueue<{ success: boolean }>(
    `/api/v3/transactions/${id}/category`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify({ categoryId }),
    },
    { label: "transaction" },
  );
}

export function setV3TransactionExcluded(
  id: number,
  excluded: boolean,
): Promise<MutationResult<{ success: boolean }>> {
  return mutateWithOfflineQueue<{ success: boolean }>(
    `/api/v3/transactions/${id}/exclude`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify({ excluded }),
    },
    { label: "transaction" },
  );
}
export function setV3TransactionReviewed(
  id: number,
  approved: boolean,
): Promise<MutationResult<{ success: boolean }>> {
  return mutateWithOfflineQueue<{ success: boolean }>(
    `/api/v3/transactions/${id}/approve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify({ approved }),
    },
    { label: "transaction" },
  );
}
export interface V3Account {
  id: number;
  number: string;
  label: string;
  kind: string;
  currency: string;
}

export function getV3Accounts() {
  return fetchJSON<V3Account[]>("/api/v3/accounts", { headers: headers() });
}

export interface ManualTransactionInput {
  accountNumber: string;
  date: string;
  description: string;
  amount: string;
  kind: "expense" | "income";
  categoryId?: number | null;
}

export function createV3ManualTransaction(
  input: ManualTransactionInput,
): Promise<MutationResult<{ id: number }>> {
  return mutateWithOfflineQueue<{ id: number }>(
    "/api/v3/transactions/manual",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify(input),
    },
    { label: "transaction" },
  );
}
export function createV3Account(input: {
  label: string;
  currency?: string;
  kind?: "bank" | "card" | "other";
}) {
  return fetchJSON<{ id: number; number: string; label: string; kind: string; currency: string }>(
    "/api/v3/accounts",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify(input),
    },
  );
}
export function createV3Goal(input: {
  name: string;
  targetAmount: string;
  targetDate?: string | null;
}): Promise<MutationResult<{ id: number }>> {
  return mutateWithOfflineQueue<{ id: number }>(
    "/api/v3/goals",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify(input),
    },
    { label: "goal" },
  );
}
export function createV3Asset(input: {
  name: string;
  value: string;
  isLiability?: boolean;
  type?: string;
}): Promise<MutationResult<{ id: number }>> {
  return mutateWithOfflineQueue<{ id: number }>(
    "/api/v3/assets",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify(input),
    },
    { label: "asset" },
  );
}

export function createV3Budget(input: {
  categoryId: number;
  monthlyAmount: string;
  period?: string;
}): Promise<MutationResult<{ budgetId: number; lineId: number }>> {
  return mutateWithOfflineQueue<{ budgetId: number; lineId: number }>(
    "/api/v3/plan/budget",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify(input),
    },
    { label: "budget" },
  );
}
