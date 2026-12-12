import { fetchJSON } from "./api";

export interface MemberBudgetRow {
  categoryId: number;
  categoryName: string;
  monthlyAmount: number;
  spent: number;
}

export interface MemberBudgets {
  memberId: string;
  month: string;
  rows: MemberBudgetRow[];
  totalSpent: number;
}

export function getMemberBudgets(memberId: string, month: string) {
  return fetchJSON<MemberBudgets>(
    `/api/budgets/members?memberId=${encodeURIComponent(memberId)}&month=${encodeURIComponent(month)}`,
  );
}

export function setMemberBudget(memberId: string, categoryId: number, amount: number) {
  return fetchJSON<{ success: boolean }>("/api/budgets/members", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ memberId, categoryId, amount }),
  });
}

export function deleteMemberBudget(memberId: string, categoryId: number) {
  return fetchJSON<{ success: boolean }>("/api/budgets/members", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ memberId, categoryId }),
  });
}
