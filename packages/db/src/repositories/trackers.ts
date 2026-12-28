import { withWorkspace, type SqlClient } from "../client";

export type TrackerDimension = "category" | "tag" | "account" | "payee";

/** Spend for one non-category tracker dimension; category trackers use the summary endpoint. */
export async function getTrackerSpend(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  dimension: TrackerDimension,
  target: string,
  hidden: string[] = [],
): Promise<number> {
  const value = target.trim();
  if (!value || dimension === "category") return 0;
  return withWorkspace(client, workspaceId, async (tx) => {
    if (dimension === "tag") {
      const row = await tx.get<{ total: string }>(
        `SELECT COALESCE(SUM(t.spend), 0)::text AS total
           FROM v_spend_rows t
           JOIN transaction_tags tt
             ON tt.transaction_id = t.transaction_id AND tt.workspace_id = t.workspace_id
          WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date AND tt.tag = $4
            AND (t.account_number IS NULL OR NOT (t.account_number = ANY($5::text[])))`,
        [workspaceId, from, to, value, hidden],
      );
      return Number(row?.total ?? 0);
    }
    if (dimension === "account") {
      const row = await tx.get<{ total: string }>(
        `SELECT COALESCE(SUM(spend), 0)::text AS total
           FROM v_spend_rows
          WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date AND account_number = $4
            AND (account_number IS NULL OR NOT (account_number = ANY($5::text[])))`,
        [workspaceId, from, to, value, hidden],
      );
      return Number(row?.total ?? 0);
    }
    const row = await tx.get<{ total: string }>(
      `SELECT COALESCE(SUM(t.spend), 0)::text AS total
         FROM v_spend_rows t
         JOIN transactions source
           ON source.id = t.transaction_id AND source.workspace_id = t.workspace_id
         JOIN payees p ON p.id = source.payee_id AND p.workspace_id = source.workspace_id
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date
          AND LOWER(p.name) = LOWER($4)
          AND (t.account_number IS NULL OR NOT (t.account_number = ANY($5::text[])))`,
      [workspaceId, from, to, value, hidden],
    );
    return Number(row?.total ?? 0);
  });
}
