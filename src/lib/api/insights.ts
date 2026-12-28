import type { Anomaly } from "@/server/insights/anomalies";
import type { BillForecast } from "@/server/insights/forecast";
import type { Series } from "@/server/insights/recurring";
import type { Rule } from "@/server/rules/engine";
import { ApiError, apiFetch, fetchJSON, friendlyError, jsonBody } from "./core";

export function getToday() {
  return fetchJSON<import("@/server/coach/digest").CoachDigest>(`/api/today`);
}

export function getSuggestions() {
  return fetchJSON<{
    suggestions: import("../suggestions").Suggestion[];
    insights?: import("../insight-evidence").InsightDraft[];
    benefitMatches?: import("../benefits").BenefitMatch[];
    benefitPersonalization?: boolean;
    coverage?: import("../coverage").CoverageScore;
    dismissed: string[];
    stageHints: import("../stage-detect").StageHint[];
    donations?: { year: number; total: number }[];
  }>(`/api/suggestions`);
}

export function dismissSuggestion(key: string) {
  return fetchJSON<{ success: boolean }>(`/api/suggestions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key }),
  });
}

export function snoozeSuggestion(key: string, days = 7) {
  return fetchJSON<{ success: boolean }>(`/api/suggestions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, action: "snoozed", days }),
  });
}

export function completeSuggestion(key: string) {
  return fetchJSON<{ success: boolean }>(`/api/suggestions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, action: "done" }),
  });
}

export function getPivot(months: number) {
  return fetchJSON<{ months: string[]; rows: import("../pivot").PivotRow[] }>(
    `/api/pivot?months=${months}`,
  );
}

export interface InsightsPayload {
  ignoredSeries?: Series[];
  series: Series[];
  forecast: BillForecast[];
  anomalies: Anomaly[];
  /** Open installment plans: total owed, 12-month runoff and each plan. */
  installments: ReturnType<typeof import("@/server/insights/installments").openInstallments>;
}

export function getInsights() {
  return fetchJSON<InsightsPayload>("/api/insights");
}

export function reviewRecurring(
  merchant: string,
  action: "keep" | "ignore" | "restore",
  reviewId?: number,
) {
  return fetchJSON<{ ok: true }>("/api/insights/recurring/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ merchant, action, reviewId }),
  });
}

export function listRules() {
  return fetchJSON<Rule[]>("/api/rules");
}

export function createRule(rule: Omit<Rule, "id">) {
  return fetchJSON<{ id: number }>("/api/rules", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(rule),
  });
}

export async function deleteRule(id: number) {
  const res = await apiFetch(`/api/rules/${id}`, { method: "DELETE" });
  if (!res.ok)
    throw new ApiError(friendlyError(res.status, await res.text().catch(() => "")), res.status);
}

export function previewRule(rule: Omit<Rule, "id">) {
  return fetchJSON<{ count: number; sample: string[] }>("/api/rules/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rule }),
  });
}

export function createRuleWithPast(rule: Omit<Rule, "id">, applyToPast: boolean) {
  return fetchJSON<{ id: number; applied: number; undoToken: string | null }>("/api/rules", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...rule, applyToPast }),
  });
}

export function undoRuleApplication(token: string) {
  return fetchJSON<{ ok: true }>("/api/rules/undo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
}

export function getPeriodic() {
  return fetchJSON<import("../periodic").PeriodicPayload>(`/api/periodic`);
}

export function savePeriodic(item: Record<string, unknown>) {
  return fetchJSON<{ success: boolean }>(`/api/periodic`, {
    method: item.id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item }),
  });
}

export function dismissPeriodicSuggestion(autoKey: string) {
  return fetchJSON<{ success: boolean }>(`/api/periodic`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dismiss: autoKey }),
  });
}

export function deletePeriodic(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/periodic?id=${id}`, { method: "DELETE" });
}

export function getCashflowHealth() {
  return fetchJSON<{
    hasData: boolean;
    signs: import("../cashflow-health").CashflowSign[];
    level: import("../cashflow-health").CashflowLevel;
    avgIncome: number;
    avgExpenses: number;
    savingsVolatility: number;
    monthsOfHistory: number;
  }>(`/api/cashflow-health`);
}

export function getResilience() {
  return fetchJSON<import("../resilience").Resilience & { ageOfMoney: number | null }>(
    `/api/resilience`,
  );
}

export function getRecap(query: { month?: string; year?: number }) {
  const q = query.year ? `year=${query.year}` : query.month ? `month=${query.month}` : "";
  return fetchJSON<
    | { mode: "month"; recap: import("../recap").MonthRecap }
    | { mode: "year"; recap: import("../recap").YearRecap }
  >(`/api/recap?${q}`);
}

export interface SpendChange {
  compare: "month" | "year";
  now: { from: string; to: string; total: number };
  before: { from: string; to: string; total: number };
  change: number;
  hasHistory: boolean;
  drivers: import("../spend-change").Driver[];
}

export function getSpendChange(compare: "month" | "year") {
  return fetchJSON<SpendChange>(`/api/spend-change?compare=${compare}`);
}

export type ManualRecurring = Awaited<
  ReturnType<
    ReturnType<typeof import("@/server/insights/manual-recurring").createManualRecurring>["list"]
  >
>[number];
export type ManualRecurringInput = {
  name?: string;
  account?: string | null;
  cadence?: "weekly" | "monthly" | "yearly";
  amount?: number | null;
  dayOfMonth?: number | null;
  startDate?: string;
};
export function listManualRecurring() {
  return fetchJSON<{ items: ManualRecurring[] }>("/api/recurring/manual");
}
export function createManualRecurringItem(input: ManualRecurringInput) {
  return fetchJSON<{ id: number }>("/api/recurring/manual", jsonBody("POST", input));
}
export function updateManualRecurring(
  id: number,
  body: ManualRecurringInput | { attach: number } | { detach: number } | { restore: true },
) {
  return fetchJSON<unknown>(`/api/recurring/manual/${id}`, jsonBody("PATCH", body));
}
export function deleteManualRecurring(id: number) {
  return fetchJSON<unknown>(`/api/recurring/manual/${id}`, { method: "DELETE" });
}
export function getManualRecurringCandidates(id: number) {
  return fetchJSON<{
    candidates: { id: number; date: string; amount: number; description: string }[];
  }>(`/api/recurring/manual/${id}`);
}
