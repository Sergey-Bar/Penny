export {
  getBusinessProfile,
  getBusinessVat,
  getBusinessReport,
  saveBusinessProfile,
} from "./v3-business";

import { fetchJSON, jsonBody } from "./core";

export function askQuestion(question: string) {
  return fetchJSON<import("../ask").AskAnswer>(`/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
}

export function getLifeProgress() {
  return fetchJSON<Record<string, string[]>>("/api/life");
}

export function saveLifeProgress(progress: Record<string, string[]>) {
  return fetchJSON<Record<string, string[]>>("/api/life", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ progress }),
  });
}

export function getCreditScores() {
  return fetchJSON<{ scores: import("../credit-score").CreditScore[] }>("/api/credit-scores");
}

export function addCreditScore(entry: {
  date: string;
  score: number;
  bureau: string;
  note?: string;
}) {
  return fetchJSON<import("../credit-score").CreditScore>(
    "/api/credit-scores",
    jsonBody("POST", entry),
  );
}

export function deleteCreditScore(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/credit-scores/${id}`, { method: "DELETE" });
}

export function getSavingsDone() {
  return fetchJSON<{ done: import("../money-on-table").DoneSaving[] }>("/api/savings-done");
}

export function setSavingDone(key: string, yearly: number, done: boolean) {
  return fetchJSON<{ success: boolean }>(
    "/api/savings-done",
    jsonBody("POST", { key, yearly, done }),
  );
}

export type VaultDocument = {
  id: number;
  name: string;
  category:
    "identity" | "tax" | "property" | "insurance" | "pension" | "contract" | "receipt" | "other";
  mime: string;
  size: number;
  sha256: string;
  createdAt: string;
  expiresAt: string | null;
  tags: string[];
  owner: string | null;
  linkedType: "account" | "policy" | "property" | "person" | null;
  linkedId: number | null;
};
export function getVaultDocuments() {
  return fetchJSON<{ documents: VaultDocument[]; expiring: VaultDocument[] }>("/api/vault");
}
export function uploadVaultDocument(
  file: File,
  category: string,
  meta: {
    name?: string;
    tags?: string;
    expiresAt?: string;
    owner?: string;
    linkedType?: "account" | "policy" | "property" | "person";
    linkedId?: number;
  } = {},
) {
  const form = new FormData();
  form.set("file", file);
  form.set("category", category);
  if (meta.name) form.set("name", meta.name);
  if (meta.tags) form.set("tags", meta.tags);
  if (meta.expiresAt) form.set("expiresAt", meta.expiresAt);
  if (meta.owner) form.set("owner", meta.owner);
  if (meta.linkedType) form.set("linkedType", meta.linkedType);
  if (meta.linkedId) form.set("linkedId", String(meta.linkedId));
  return fetchJSON<VaultDocument>("/api/vault", { method: "POST", body: form });
}
export function deleteVaultDocument(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/vault/${id}`, { method: "DELETE" });
}

export function getPerformance(params: { from?: string; to?: string; benchmark?: string } = {}) {
  const query = new URLSearchParams();
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.benchmark) query.set("benchmark", params.benchmark);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return fetchJSON<{
    points: { date: string; value: number }[];
    series: {
      date: string;
      index: number;
      returnPct: number;
      periodReturn: number;
    }[];
    twr: number;
    mwr: number | null;
    drawdown: {
      maxDrawdown: number;
      peakDate: string | null;
      troughDate: string | null;
      currentDrawdown: number;
    };
    benchmark: { date: string; portfolio: number; benchmark: number }[];
    benchmarkMeta: {
      symbol: string;
      name: string | null;
      currency: string | null;
      available: boolean;
      reason: string | null;
    };
    cost: { grossReturn: number; fees: number; taxes: number; netReal: number; totalDrag: number };
  }>("/api/performance" + suffix);
}
export interface TransferDestination {
  id: number;
  workspaceId?: number;
  name: string;
  kind: string;
  tracked: boolean;
  assetId: number | null;
  archived: boolean;
  createdAt?: string;
}

export function getTransferDestinations() {
  return fetchJSON<{ destinations: TransferDestination[] }>("/api/transfer-destinations");
}

export function createTransferDestination(body: {
  name: string;
  kind?: string;
  tracked?: boolean;
  assetId?: number | null;
}) {
  return fetchJSON<{ id: number; destinations: TransferDestination[] }>(
    "/api/transfer-destinations",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export function deleteTransferDestination(id: number) {
  return fetchJSON<{ ok?: boolean }>(`/api/transfer-destinations/${id}`, { method: "DELETE" });
}

export function markTransactionDestination(transactionId: number, destinationId: number | null) {
  return fetchJSON<{
    undoToken: string;
    preview: { after: { flowType: string; countedInSpending: boolean } };
  }>(`/api/transactions/${transactionId}/destination`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ destinationId }),
  });
}

export function undoTransactionDestination(token: string) {
  return fetchJSON<{ ok: boolean }>("/api/transfer-destinations/undo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
}

export interface WithholdingRow {
  id: string;
  year: number;
  source: string;
  kind: string;
  actual: number;
  estimated: number;
  difference: number;
  status: "matched" | "over" | "under";
}

export function getWithholding() {
  return fetchJSON<{ records: unknown[]; rows: WithholdingRow[] }>("/api/tax/withholding");
}

export function saveWithholding(records: unknown[]) {
  return fetchJSON<{ records: unknown[]; rows: WithholdingRow[] }>("/api/tax/withholding", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ records }),
  });
}

export function getWatchOnlyWallets() {
  return fetchJSON<{
    wallets: {
      id: number;
      label: string;
      network: string;
      address: string;
      balance: number | null;
      valueUsd: number | null;
      cachedAt: string | null;
    }[];
  }>("/api/crypto/watch-only");
}

export function addWatchOnlyWallet(body: { label: string; network: string; address: string }) {
  return fetchJSON<{ wallet: unknown }>("/api/crypto/watch-only", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteWatchOnlyWallet(id: number) {
  return fetchJSON<{ ok: boolean }>(`/api/crypto/watch-only?id=${id}`, { method: "DELETE" });
}

export function syncWatchOnlyWallet(id: number) {
  return fetchJSON<{ wallet: unknown }>("/api/crypto/watch-only/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
}

export interface ComparableRangePayload {
  count: number;
  minPricePerSqm: number;
  maxPricePerSqm: number;
  medianPricePerSqm: number;
  region: string;
  dateFrom: string;
  dateTo: string;
  label: string;
}

export function getPropertyComparables() {
  return fetchJSON<{ comparables: unknown[]; range: ComparableRangePayload | null }>(
    "/api/property-comparables",
  );
}

export function savePropertyComparables(comparables: unknown[]) {
  return fetchJSON<{ comparables: unknown[]; range: ComparableRangePayload | null }>(
    "/api/property-comparables",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ comparables }),
    },
  );
}
