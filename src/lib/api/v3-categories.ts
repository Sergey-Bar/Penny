import type { Category } from "@/lib/types";
import { fetchJSON } from "./core";
import type { CategoryDetail } from "./categories";
import { getV3Categories } from "./v3";

export function listCategories(): Promise<Category[]> {
  return getV3Categories();
}

export function getCategoryDetail(id: number, params: { from: string; to: string }) {
  const query = new URLSearchParams({ from: params.from, to: params.to });
  return fetchJSON<CategoryDetail>(`/api/v3/categories/${id}/detail?${query}`);
}

export function createCategory(input: {
  name: string;
  kind: "expense" | "income";
  parentId?: number | null;
  color?: string;
}) {
  return fetchJSON<Category>("/api/v3/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function updateCategory(
  id: number,
  input: {
    name?: string;
    color?: string;
    parentId?: number | null;
    budgetMode?: "budgeted" | "tracking";
  },
) {
  return fetchJSON<Category>(`/api/v3/categories/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function deleteCategory(id: number) {
  return fetchJSON<{ success: boolean; unassignedTransactionCount: number }>(
    `/api/v3/categories/${id}`,
    { method: "DELETE" },
  );
}

export function setBudgetModes(budgetedIds: number[]) {
  return fetchJSON<{ success: boolean }>("/api/v3/categories/budget-modes", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ budgetedIds }),
  });
}
