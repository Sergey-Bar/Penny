import "server-only";

import { isISODate } from "@penny/core/dates";
import type { PlannedInput } from "@penny/db";
import { PLANNED_STATUSES, type PlannedStatus } from "@/lib/planned";
import { assertCanonicalAmount } from "@/lib/money-contract";

const text = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
const strictNumber = (v: unknown): number =>
  typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
const day = (v: unknown): string | null => (isISODate(v) ? v : null);

/** Validates the planned-expense form. Returns a message in English or the clean input. */
export function parsePlannedInput(body: unknown): PlannedInput | string {
  const item = (body ?? {}) as Record<string, unknown>;
  const id = item.id == null ? undefined : strictNumber(item.id);
  if (id !== undefined && (!Number.isSafeInteger(id) || id <= 0)) return "invalid id";

  const description = text(item.description, 80);
  if (!description) return "a planned expense needs a description";
  let amount: number;
  try {
    amount = assertCanonicalAmount(item.amount);
  } catch {
    return "amount must be a positive number with at most two decimals";
  }
  if (amount <= 0 || amount >= 1e10) return "amount must be a positive number";
  const date = day(item.date);
  if (!date) return "date must be YYYY-MM-DD";
  const installments =
    item.installments == null || item.installments === "" ? 1 : strictNumber(item.installments);
  if (!Number.isSafeInteger(installments) || installments < 1 || installments > 60)
    return "installments must be 1 to 60";

  const status =
    item.status == null || item.status === "" ? undefined : (item.status as PlannedStatus);
  if (status !== undefined && !PLANNED_STATUSES.includes(status)) return "unknown status";

  const categoryId =
    item.categoryId == null || item.categoryId === "" ? null : strictNumber(item.categoryId);
  if (categoryId !== null && (!Number.isSafeInteger(categoryId) || categoryId <= 0))
    return "invalid category";

  return {
    id,
    description,
    amount,
    date,
    account: text(item.account, 60),
    installments,
    matchPattern: text(item.matchPattern, 60),
    categoryId,
    owner: text(item.owner, 40),
    notes: text(item.notes, 500),
    status,
  };
}
