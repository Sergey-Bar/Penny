import "server-only";

import { isISODate } from "@penny/core/dates";
import { getDb } from "@/server/db";

const round = (value: number) => Math.round(value * 100) / 100;
const strictNumber = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

export interface ExternalPayment {
  id: number;
  date: string;
  description: string;
  category: string;
  amount: number;
  paidBy: string;
  householdSharePct: number;
  householdShare: number;
  notes: string | null;
}

interface Row {
  id: number;
  date: string;
  description: string;
  category: string;
  amount: number;
  paidBy: string;
  householdSharePct: number;
  notes: string | null;
}

const rowOf = (row: Row): ExternalPayment => ({
  ...row,
  householdShare: round((row.amount * row.householdSharePct) / 100),
});

export function listExternalPayments(workspaceId: number): ExternalPayment[] {
  return (
    getDb()
      .prepare(
        `SELECT id, date, description, category, amount, paid_by AS paidBy,
                household_share_pct AS householdSharePct, notes
         FROM external_payments WHERE workspace_id = ? ORDER BY date DESC, id DESC`,
      )
      .all(workspaceId) as Row[]
  ).map(rowOf);
}

export function createExternalPayment(
  workspaceId: number,
  input: {
    date?: string;
    description?: string;
    category?: string;
    amount?: number;
    paidBy?: string;
    householdSharePct?: number;
    notes?: string;
  },
): ExternalPayment | null {
  const description =
    typeof input.description === "string" ? input.description.trim().slice(0, 200) : "";
  const paidBy = typeof input.paidBy === "string" ? input.paidBy.trim().slice(0, 120) : "";
  const category =
    typeof input.category === "string" && input.category.trim()
      ? input.category.trim().slice(0, 60)
      : "other";
  const amount = strictNumber(input.amount);
  const share = input.householdSharePct == null ? 50 : strictNumber(input.householdSharePct);
  if (
    !description ||
    !paidBy ||
    !isISODate(input.date) ||
    amount == null ||
    amount < 0 ||
    share == null ||
    share < 0 ||
    share > 100
  )
    return null;
  const id = Number(
    getDb()
      .prepare(
        `INSERT INTO external_payments
           (workspace_id, date, description, category, amount, paid_by, household_share_pct, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        input.date,
        description,
        category,
        round(amount),
        paidBy,
        round(share),
        typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
      ).lastInsertRowid,
  );
  return listExternalPayments(workspaceId).find((row) => row.id === id) ?? null;
}

export function deleteExternalPayment(workspaceId: number, id: number): boolean {
  return (
    getDb()
      .prepare("DELETE FROM external_payments WHERE workspace_id = ? AND id = ?")
      .run(workspaceId, id).changes > 0
  );
}

export interface ExternalPaymentSummary {
  total: number;
  householdShare: number;
  byCategory: { category: string; total: number; householdShare: number }[];
}

export function externalPaymentSummary(workspaceId: number): ExternalPaymentSummary {
  const rows = listExternalPayments(workspaceId);
  const byCategory = new Map<string, { total: number; householdShare: number }>();
  let total = 0;
  let householdShare = 0;
  for (const row of rows) {
    total += row.amount;
    householdShare += row.householdShare;
    const current = byCategory.get(row.category) ?? { total: 0, householdShare: 0 };
    current.total += row.amount;
    current.householdShare += row.householdShare;
    byCategory.set(row.category, current);
  }
  return {
    total: round(total),
    householdShare: round(householdShare),
    byCategory: [...byCategory.entries()]
      .map(([category, value]) => ({
        category,
        total: round(value.total),
        householdShare: round(value.householdShare),
      }))
      .sort((a, b) => b.householdShare - a.householdShare),
  };
}
