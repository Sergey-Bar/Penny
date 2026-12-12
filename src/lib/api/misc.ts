import { fetchJSON, jsonBody } from "./core";

export function getBusinessProfile() {
  return fetchJSON<{
    profile: import("@/server/db/queries/business-profile").BusinessProfile;
    enabled: boolean;
  }>(`/api/business/profile`);
}

export function saveBusinessProfile(body: {
  enabled?: boolean;
  profile: Partial<import("@/server/db/queries/business-profile").BusinessProfile>;
}) {
  return fetchJSON<{
    profile: import("@/server/db/queries/business-profile").BusinessProfile;
    enabled: boolean;
  }>(`/api/business/profile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function getBusinessVat(from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  return fetchJSON<{
    estimate: import("@/server/business/vat").VatEstimate;
    deadlines: import("@/server/business/vat").BusinessDeadline[];
  }>(`/api/business/vat${params.size ? `?${params}` : ""}`);
}

export function getBusinessReport(from: string, to: string) {
  return fetchJSON<import("@/server/db/queries/business").BusinessReport>(
    `/api/business?from=${from}&to=${to}`,
  );
}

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
