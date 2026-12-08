import "server-only";

import { getDb } from "@/server/db";

const round = (value: number) => Math.round(value * 100) / 100;

export interface CareCost {
  id: number;
  person: string;
  date: string;
  category: string;
  amount: number;
  benefit: number;
  outOfPocket: number;
  notes: string | null;
}

interface Row {
  id: number;
  person: string;
  date: string;
  category: string;
  amount: number;
  benefit: number;
  notes: string | null;
}

const rowOf = (row: Row): CareCost => ({
  ...row,
  outOfPocket: round(Math.max(0, row.amount - row.benefit)),
});

export function listCareCosts(workspaceId: number): CareCost[] {
  return (
    getDb()
      .prepare(
        `SELECT id, person, date, category, amount, benefit, notes
         FROM care_costs WHERE workspace_id = ? ORDER BY date DESC, id DESC`,
      )
      .all(workspaceId) as Row[]
  ).map(rowOf);
}

export function createCareCost(
  workspaceId: number,
  input: {
    person?: string;
    date?: string;
    category?: string;
    amount?: number;
    benefit?: number;
    notes?: string;
  },
): CareCost | null {
  const person = typeof input.person === "string" ? input.person.trim().slice(0, 120) : "";
  const amount = Number(input.amount);
  const benefit = input.benefit == null ? 0 : Number(input.benefit);
  if (
    !person ||
    !/^\d{4}-\d{2}-\d{2}$/.test(String(input.date)) ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isFinite(benefit) ||
    benefit < 0
  )
    return null;
  const category =
    typeof input.category === "string" && input.category.trim()
      ? input.category.trim().slice(0, 60)
      : "other";
  const id = Number(
    getDb()
      .prepare(
        `INSERT INTO care_costs (workspace_id, person, date, category, amount, benefit, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        person,
        input.date,
        category,
        round(amount),
        round(Math.min(benefit, amount)),
        typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
      ).lastInsertRowid,
  );
  return listCareCosts(workspaceId).find((row) => row.id === id) ?? null;
}

export function deleteCareCost(workspaceId: number, id: number): boolean {
  return (
    getDb().prepare("DELETE FROM care_costs WHERE workspace_id = ? AND id = ?").run(workspaceId, id)
      .changes > 0
  );
}

export interface CareSummary {
  total: number;
  benefit: number;
  outOfPocket: number;
  byCategory: { category: string; total: number; outOfPocket: number }[];
}

export function careSummary(workspaceId: number): CareSummary {
  const rows = listCareCosts(workspaceId);
  const byCategory = new Map<string, { total: number; outOfPocket: number }>();
  let total = 0;
  let benefit = 0;
  for (const row of rows) {
    total += row.amount;
    benefit += row.benefit;
    const current = byCategory.get(row.category) ?? { total: 0, outOfPocket: 0 };
    current.total += row.amount;
    current.outOfPocket += row.outOfPocket;
    byCategory.set(row.category, current);
  }
  return {
    total: round(total),
    benefit: round(benefit),
    outOfPocket: round(Math.max(0, total - benefit)),
    byCategory: [...byCategory.entries()]
      .map(([category, value]) => ({
        category,
        total: round(value.total),
        outOfPocket: round(value.outOfPocket),
      }))
      .sort((a, b) => b.outOfPocket - a.outOfPocket),
  };
}
