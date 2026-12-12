import type { Budget } from "../types";
import { fetchJSON } from "./core";

export function getBudgets() {
  return fetchJSON<Budget[]>("/api/budgets");
}

export function getFlowMatches() {
  return fetchJSON<import("../flow-matches").FlowMatchView[]>("/api/flow-matches");
}

/** Undo one automatic pairing; the rows return to their previous classification. */
export function cancelFlowMatch(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/flow-matches/${id}`, { method: "DELETE" });
}

export function getBudgetPeriod(month?: string) {
  return fetchJSON<import("../finance-period").BudgetPeriodPayload>(
    `/api/budgets/period${month ? `?month=${month}` : ""}`,
  );
}

export function setBudgetRollover(
  categoryId: number,
  rollover: import("../finance-period").RolloverRule,
) {
  return fetchJSON<{ success: boolean }>("/api/budgets/period", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ categoryId, rollover }),
  });
}

export function updateBudget(categoryId: number, amount: number | null) {
  return fetchJSON<{ success: boolean }>("/api/budgets", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ categoryId, amount }),
  });
}

export function getBudgetSuggestions() {
  return fetchJSON<import("../budget-suggest").BudgetSuggestion[]>("/api/budgets/suggest");
}

export function getBudgetMoves(month: string) {
  return fetchJSON<import("../budget-moves").BudgetMove[]>(`/api/budgets/moves?month=${month}`);
}

export function addBudgetMove(month: string, move: import("../budget-moves").BudgetMove) {
  return fetchJSON<import("../budget-moves").BudgetMove[]>("/api/budgets/moves", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ month, ...move }),
  });
}

export function undoBudgetMove(month: string, index?: number) {
  return fetchJSON<import("../budget-moves").BudgetMove[]>(
    `/api/budgets/moves?month=${month}${index == null ? "" : `&index=${index}`}`,
    { method: "DELETE" },
  );
}

export function getIncomeSmoothing() {
  return fetchJSON<{ smoothing: import("../smoothing").Smoothing | null }>(
    "/api/budgets/smoothing",
  );
}

export function getOverdraft() {
  return fetchJSON<import("../overdraft").OverdraftCost & { balance: number | null }>(
    "/api/overdraft",
  );
}
