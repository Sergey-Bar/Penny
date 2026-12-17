import type { Rule } from "@penny/core/rules";
import { ApiError, apiFetch, fetchJSON, friendlyError } from "./core";
import { getV3Categories } from "./v3";

type NewRule = Omit<Rule, "id">;

export function listRules() {
  return fetchJSON<Rule[]>("/api/v3/rules");
}

export function createRule(rule: NewRule) {
  return fetchJSON<{ id: number }>("/api/v3/rules", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(rule),
  });
}

export async function deleteRule(id: number) {
  const res = await apiFetch(`/api/v3/rules/${id}`, { method: "DELETE" });
  if (!res.ok)
    throw new ApiError(friendlyError(res.status, await res.text().catch(() => "")), res.status);
}

export function previewRule(rule: NewRule) {
  return fetchJSON<{ count: number; sample: string[] }>("/api/v3/rules/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rule }),
  });
}

export function createRuleWithPast(rule: NewRule, applyToPast: boolean) {
  return fetchJSON<{ id: number; applied: number; undoToken: string | null }>("/api/v3/rules", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...rule, applyToPast }),
  });
}

export function undoRuleApplication(token: string) {
  return fetchJSON<{ ok: true }>("/api/v3/rules/undo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
}

export async function getCategories(): Promise<{ id: number; name: string }[]> {
  const categories = await getV3Categories();
  return categories.filter((category) => category.kind === "expense");
}

export interface ExcludedMerchantRule {
  id: number;
  provider: string;
  merchantKey: string;
  createdAt: string;
}

export function listExcludedMerchants() {
  return fetchJSON<{ rules: ExcludedMerchantRule[] }>("/api/v3/excluded-merchants");
}

export function deleteExcludedMerchantRule(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/v3/excluded-merchants/${id}`, {
    method: "DELETE",
  });
}
