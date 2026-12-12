import type { InsurancePayload, PlanPayload } from "../types";
import { ApiError, apiFetch, fetchJSON, friendlyError } from "./core";

export function getPlan() {
  return fetchJSON<PlanPayload>(`/api/plan`);
}

export function savePlan(plan: PlanPayload["plan"]) {
  return fetchJSON<PlanPayload["plan"]>(`/api/plan`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan }),
  });
}

export function savePlanItem(kind: "goal" | "policy" | "netWorth", item: Record<string, unknown>) {
  return fetchJSON<{ success: boolean }>(`/api/plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, item }),
  });
}

export function deletePlanItem(kind: "goal" | "policy" | "netWorth", key: number | string) {
  const param = kind === "netWorth" ? `date=${encodeURIComponent(String(key))}` : `id=${key}`;
  return fetchJSON<{ success: boolean }>(`/api/plan?kind=${kind}&${param}`, { method: "DELETE" });
}

export function getInsurance() {
  return fetchJSON<InsurancePayload>(`/api/insurance`);
}

/** Creates a policy, or updates it when item.id is set. */
export function saveInsurancePolicy(item: Record<string, unknown>) {
  return fetchJSON<{ success: boolean; id: number }>(`/api/insurance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item }),
  });
}

export function deleteInsurancePolicy(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/insurance/${id}`, { method: "DELETE" });
}

export function uploadInsuranceDocument(policyId: number, file: File, kind: string) {
  const form = new FormData();
  form.set("file", file);
  form.set("kind", kind);
  return fetchJSON<import("../types").InsuranceDocument>(`/api/insurance/${policyId}/documents`, {
    method: "POST",
    body: form,
  });
}

export function setInsuranceDocumentKind(docId: number, kind: string) {
  return fetchJSON<{ success: boolean }>(`/api/insurance/documents/${docId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind }),
  });
}

export function setInsuranceClaimStatus(docId: number, claimStatus: string) {
  return fetchJSON<{ success: boolean }>(`/api/insurance/documents/${docId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ claimStatus }),
  });
}

export function deleteInsuranceDocument(docId: number) {
  return fetchJSON<{ success: boolean }>(`/api/insurance/documents/${docId}`, { method: "DELETE" });
}

/** The stored file as a blob, so a non-default workspace opens the right one. */
export async function fetchInsuranceDocument(docId: number) {
  const res = await apiFetch(`/api/insurance/documents/${docId}`);
  if (!res.ok)
    throw new ApiError(friendlyError(res.status, await res.text().catch(() => "")), res.status);
  return res.blob();
}

export function getPlanned() {
  return fetchJSON<import("../planned").PlannedPayload>(`/api/planned`);
}

/** Creates a planned expense, or updates it when item.id is set. */
export function savePlannedItem(item: Record<string, unknown>) {
  return fetchJSON<{ success: boolean; id: number }>(`/api/planned`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item }),
  });
}

export function deletePlannedItem(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/planned/${id}`, { method: "DELETE" });
}

export function setPlannedItemStatus(id: number, status: "planned" | "matched" | "cancelled") {
  return fetchJSON<{ success: boolean }>(`/api/planned/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

export function plannedAction(
  action: "match" | "link" | "reject" | "unlink",
  ids: { itemId?: number; txnId?: number } = {},
) {
  return fetchJSON<{ success?: boolean; matched?: number; ambiguous?: number }>(
    `/api/planned/act`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...ids }),
    },
  );
}

export function getControl(month?: string) {
  return fetchJSON<import("../financial-control").ControlPayload>(
    "/api/control" + (month ? `?month=${encodeURIComponent(month)}` : ""),
  );
}
export function controlAction(body: Record<string, unknown>) {
  return fetchJSON<{
    success?: boolean;
    matches?: import("../financial-control").GoalLink[];
    undoId?: number;
  }>("/api/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
