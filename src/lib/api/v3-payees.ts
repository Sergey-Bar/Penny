import type { Payee, PayeeMergePreview, PayeeReportRow } from "@penny/db";
import { fetchJSON } from "./core";

export interface PayeeResponse {
  payees: Payee[];
  report?: PayeeReportRow[];
}

export function getPayees(from?: string, to?: string) {
  const query = from && to ? `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}` : "";
  return fetchJSON<PayeeResponse>(`/api/v3/payees${query}`);
}

export function createPayeeAction(name: string, defaultCategoryId?: number | null) {
  return fetchJSON<{ payee: Payee }>("/api/v3/payees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "create", name, defaultCategoryId }),
  });
}

export function addPayeeAliasAction(id: number, pattern: string, sourceKey?: string | null) {
  return fetchJSON<{ added: boolean }>("/api/v3/payees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "alias", id, pattern, sourceKey }),
  });
}

export function assignPayeeAction(transactionId: number, payeeId: number | null) {
  return fetchJSON<{ assigned: boolean }>("/api/v3/payees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "assign", transactionId, payeeId }),
  });
}

export function previewPayeeMergeAction(id: number, targetId: number) {
  return fetchJSON<{ preview: PayeeMergePreview }>("/api/v3/payees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "merge-preview", id, targetId }),
  });
}

export function mergePayeesAction(id: number, targetId: number) {
  return fetchJSON<{ aliases: number; transactions: number }>("/api/v3/payees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "merge", id, targetId }),
  });
}

export function backfillPayeesAction() {
  return fetchJSON<{ created: number; assigned: number }>("/api/v3/payees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "backfill" }),
  });
}
