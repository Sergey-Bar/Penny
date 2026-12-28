import "server-only";

import { excludeAccounts } from "./transactions/shared";
import { getDb } from "@/server/db";

export type TrackerDimension = "category" | "tag" | "account" | "payee";

/** Spend for one non-category tracker dimension; category trackers use the summary endpoint. */
export function trackerSpend(
  workspaceId: number,
  from: string,
  to: string,
  dimension: TrackerDimension,
  target: string,
  hidden: string[] = [],
): number {
  const value = target.trim();
  if (!value || dimension === "category") return 0;
  const db = getDb();
  const exclusion = excludeAccounts(hidden, "t.account_number");
  if (dimension === "tag") {
    return (
      db
        .prepare(
          `SELECT COALESCE(SUM(t.spend), 0) AS total
             FROM v_spend_rows t
             JOIN transaction_tags tt
               ON tt.transaction_id = t.transaction_id AND tt.workspace_id = t.workspace_id
             WHERE t.workspace_id = ? AND t.date >= ? AND t.date <= ? AND tt.tag = ?${exclusion.sql}`,
        )
        .get(workspaceId, from, to, value, ...exclusion.params) as { total: number }
    ).total;
  }
  if (dimension === "account")
    return (
      db
        .prepare(
          `SELECT COALESCE(SUM(spend), 0) AS total FROM v_spend_rows t
             WHERE workspace_id = ? AND date >= ? AND date <= ? AND account_number = ?${exclusion.sql}`,
        )
        .get(workspaceId, from, to, value, ...exclusion.params) as { total: number }
    ).total;
  return (
    db
      .prepare(
        `SELECT COALESCE(SUM(t.spend), 0) AS total
           FROM v_spend_rows t
           JOIN transactions source
             ON source.id = t.transaction_id AND source.workspace_id = t.workspace_id
           JOIN payees p ON p.id = source.payee_id AND p.workspace_id = source.workspace_id
           WHERE t.workspace_id = ? AND t.date >= ? AND t.date <= ? AND p.name = ? COLLATE NOCASE${exclusion.sql}`,
      )
      .get(workspaceId, from, to, value, ...exclusion.params) as { total: number }
  ).total;
}
