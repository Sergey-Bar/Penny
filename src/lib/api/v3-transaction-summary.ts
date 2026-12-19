import { fetchJSON } from "./core";

export interface TransactionSummaryRow {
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
  allocations: { categoryId: number | null; amount: number }[];
  categoryName: string | null;
  categoryColor: string | null;
  owner: string | null;
  tags: string[];
}

export interface TransactionSummaryResponse {
  income: { total: number; count: number; largest: TransactionSummaryRow | null };
  expense: { total: number; count: number; largest: TransactionSummaryRow | null };
  net: number;
  topMerchants: { description: string; total: number; count: number }[];
  pendingReviewCount: number;
}

export interface MerchantRow {
  merchant: string;
  count: number;
  total: number;
  last: string;
}

export function getTransactionsSummary(from: string, to: string, credentialIds: number[] = []) {
  const params = new URLSearchParams({ from, to });
  for (const id of credentialIds) params.append("credentialIds", String(id));
  return fetchJSON<TransactionSummaryResponse>(`/api/v3/transactions/summary?${params}`);
}

export function getMerchantRows() {
  return fetchJSON<{ merchants: MerchantRow[] }>("/api/v3/transactions/merchants");
}
