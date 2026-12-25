import "server-only";

import { getDb } from "@/server/db";
import { finiteNumber } from "@/server/lib/api-input";
import { israelToday } from "@/lib/dates";
import { isISODate } from "@penny/core/dates";
import { supportSchedule, type SupportSchedule } from "@/lib/child-support";

const round = (value: number) => Math.round(value * 100) / 100;

export interface ChildSupportArrangement {
  id: number;
  payer: string;
  recipient: string;
  startDate: string;
  baseMonthly: number;
  annualIndexPct: number;
  notes: string | null;
  payments: { id: number; paidAt: string; amount: number; notes: string | null }[];
  schedule: SupportSchedule;
}

interface Row {
  id: number;
  payer: string;
  recipient: string;
  startDate: string;
  baseMonthly: number;
  annualIndexPct: number;
  notes: string | null;
}

export function listChildSupport(
  workspaceId: number,
  throughDate = israelToday(),
): ChildSupportArrangement[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, payer, recipient, start_date AS startDate, base_monthly AS baseMonthly,
              annual_index_pct AS annualIndexPct, notes
       FROM child_support WHERE workspace_id = ? ORDER BY start_date DESC, id DESC`,
    )
    .all(workspaceId) as Row[];
  const paymentStmt = db.prepare(
    `SELECT id, paid_at AS paidAt, amount, notes FROM child_support_payments
     WHERE support_id = ? ORDER BY paid_at DESC, id DESC`,
  );
  return rows.map((row) => {
    const payments = paymentStmt.all(row.id) as ChildSupportArrangement["payments"];
    return {
      ...row,
      payments,
      schedule: supportSchedule({
        baseMonthly: row.baseMonthly,
        annualIndexPct: row.annualIndexPct,
        startDate: row.startDate,
        throughDate,
        payments,
      }),
    };
  });
}

export function createChildSupport(
  workspaceId: number,
  input: {
    payer?: string;
    recipient?: string;
    startDate?: string;
    baseMonthly?: number;
    annualIndexPct?: number;
    notes?: string;
  },
): ChildSupportArrangement | null {
  const payer = typeof input.payer === "string" ? input.payer.trim().slice(0, 120) : "";
  const recipient = typeof input.recipient === "string" ? input.recipient.trim().slice(0, 120) : "";
  const baseMonthly = finiteNumber(input.baseMonthly);
  const annualIndexPct = input.annualIndexPct == null ? 0 : finiteNumber(input.annualIndexPct);
  if (
    !payer ||
    !recipient ||
    !isISODate(input.startDate) ||
    baseMonthly == null ||
    baseMonthly < 0 ||
    annualIndexPct == null ||
    annualIndexPct < 0
  )
    return null;
  const id = Number(
    getDb()
      .prepare(
        `INSERT INTO child_support
           (workspace_id, payer, recipient, start_date, base_monthly, annual_index_pct, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        payer,
        recipient,
        input.startDate,
        round(baseMonthly),
        round(annualIndexPct),
        typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
      ).lastInsertRowid,
  );
  return listChildSupport(workspaceId).find((row) => row.id === id) ?? null;
}

export function deleteChildSupport(workspaceId: number, id: number): boolean {
  return (
    getDb()
      .prepare("DELETE FROM child_support WHERE workspace_id = ? AND id = ?")
      .run(workspaceId, id).changes > 0
  );
}

export function addChildSupportPayment(
  workspaceId: number,
  supportId: number,
  input: { paidAt?: string; amount?: number; notes?: string },
): boolean {
  const owned = getDb()
    .prepare("SELECT 1 FROM child_support WHERE workspace_id = ? AND id = ?")
    .get(workspaceId, supportId);
  const amount = finiteNumber(input.amount);
  if (!owned || !isISODate(input.paidAt) || amount == null || amount < 0) return false;
  getDb()
    .prepare(
      `INSERT INTO child_support_payments (support_id, paid_at, amount, notes)
       VALUES (?, ?, ?, ?)`,
    )
    .run(
      supportId,
      input.paidAt,
      round(amount),
      typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
    );
  return true;
}
