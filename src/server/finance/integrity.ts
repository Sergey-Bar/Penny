import "server-only";

import type { SqlClient, SqlValue } from "@penny/db";
import { recordIntegrityViolations } from "@/server/observability/metrics";
import { writeAudit } from "@/server/audit/audit";
import { v3Database } from "@/server/v3/db";
import * as legacy from "./integrity-legacy";

export interface IntegrityReport {
  ok: boolean;
  workspaceId: number | null;
  checkedAt: string;
  foreignKeyViolations: number;
  duplicateGroups: number;
  splitSumMismatches: number;
  /** A split is only valid on an expense; an allocation on income or transfer is a bug. */
  splitOnNonExpense: number;
  categoryKindMismatches: number;
  accountMismatches: number;
  orphanImportRows: number;
  orphanJobs: number;
  stalePending: number;
  balanceDrift: number;
  flowTotals: Record<string, number>;
  flowTotalsMatch: boolean;
  transactionTotal: number;
  viewTotal: number;
  viewDifference: number;
}

export interface IntegrityRepairResult {
  accountIds: number;
  categoryClears: number;
  stalePending: number;
  orphanJobs: number;
  orphanAttempts: number;
}

const STALE_PENDING_DAYS = 14;

async function count(client: SqlClient, sql: string, params: SqlValue[] = []): Promise<number> {
  const row = await client.get<{ n: string | number }>(sql, params);
  return Number(row?.n ?? 0);
}

function workspaceClause(
  workspaceId: number | null,
  column = "workspace_id",
): [string, SqlValue[]] {
  return workspaceId == null ? ["1=1", []] : [`${column} = $1`, [workspaceId]];
}

export async function checkIntegrity(
  client: SqlClient,
  workspaceId?: number | null,
): Promise<IntegrityReport>;
export async function checkIntegrity(workspaceId?: number | null): Promise<IntegrityReport>;
export async function checkIntegrity(
  clientOrWorkspace: SqlClient | number | null = null,
  maybeWorkspace: number | null = null,
): Promise<IntegrityReport> {
  if (!clientOrWorkspace || typeof clientOrWorkspace === "number") {
    const legacyClient = v3Database();
    if (!legacyClient) {
      const ws =
        typeof clientOrWorkspace === "number" ? clientOrWorkspace : (maybeWorkspace ?? null);
      return legacy.checkIntegrity(ws);
    }
    return checkIntegrityPg(
      legacyClient,
      typeof clientOrWorkspace === "number" ? clientOrWorkspace : maybeWorkspace,
    );
  }
  return checkIntegrityPg(clientOrWorkspace, maybeWorkspace);
}

async function checkIntegrityPg(
  client: SqlClient,
  workspaceId: number | null = null,
): Promise<IntegrityReport> {
  const [where, params] = workspaceClause(workspaceId);

  // PostgreSQL enforces foreign keys natively (the schema declares real FK constraints), so
  // SQLite's `PRAGMA foreign_key_check` has no row-level equivalent here. Report 0.
  const foreignKeyViolations = 0;
  const duplicateGroups = await count(
    client,
    `SELECT COUNT(*) AS n FROM (
       SELECT dedup_hash FROM transactions WHERE ${where}
       GROUP BY dedup_hash HAVING COUNT(*) > 1
     ) sub`,
    params,
  );
  const splitSumMismatches = await count(
    client,
    `SELECT COUNT(*) AS n FROM (
       SELECT t.id
       FROM transactions t
       JOIN transaction_allocations a ON a.transaction_id = t.id
       WHERE ${workspaceId == null ? "1=1" : "t.workspace_id = $1"}
       GROUP BY t.id, t.charged_amount
       HAVING ABS(COALESCE(SUM(a.amount_cents), 0) - ABS(ROUND(t.charged_amount * 100))) > 1
     ) sub`,
    params,
  );
  const splitOnNonExpense = await count(
    client,
    `SELECT COUNT(*) AS n FROM transaction_allocations a
     JOIN transactions t ON t.id = a.transaction_id
     WHERE ${workspaceId == null ? "1=1" : "t.workspace_id = $1"} AND t.kind <> 'expense'`,
    params,
  );
  const categoryKindMismatches = await count(
    client,
    `SELECT COUNT(*) AS n
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE ${workspaceId == null ? "1=1" : "t.workspace_id = $1"} AND t.category_id IS NOT NULL AND t.kind IN ('expense','income') AND c.kind != t.kind`,
    params,
  );
  const accountMismatches = await count(
    client,
    `SELECT COUNT(*) AS n
     FROM transactions t JOIN accounts a ON a.id = t.account_id
     WHERE ${workspaceId == null ? "1=1" : "t.workspace_id = $1"} AND (a.workspace_id != t.workspace_id OR a.number != t.account_number)`,
    params,
  );
  const orphanImportRows = await count(
    client,
    `SELECT COUNT(*) AS n FROM import_batch_rows r
     LEFT JOIN transactions t ON t.id = r.transaction_id
     WHERE r.transaction_id IS NOT NULL AND t.id IS NULL`,
  );
  const orphanJobs = await count(
    client,
    `SELECT COUNT(*) AS n FROM jobs j
     LEFT JOIN workspaces w ON w.id = j.workspace_id
     WHERE j.workspace_id IS NOT NULL AND w.id IS NULL`,
  );
  const stalePending = await count(
    client,
    `SELECT COUNT(*) AS n FROM transactions
     WHERE ${where} AND status = 'pending' AND date < now() - interval '${STALE_PENDING_DAYS} days'`,
    params,
  );
  const balanceDrift = await count(
    client,
    `SELECT COUNT(*) AS n FROM account_balances
     WHERE ${workspaceId == null ? "1=1" : "workspace_id = $1"} AND ABS(COALESCE(drift, 0)) >= 1`,
    params,
  );
  const flowRows = await client.all<{ flowType: string; total: string | number }>(
    `SELECT flow_type AS "flowType", ROUND(SUM(charged_amount), 2) AS total
     FROM transactions WHERE ${where} AND status = 'completed' AND is_excluded = false
     GROUP BY flow_type`,
    params,
  );
  const flowTotals: Record<string, number> = {};
  for (const row of flowRows) flowTotals[row.flowType] = Number(row.total);
  const transactionRow = await client.get<{ total: string | number }>(
    `SELECT ROUND(COALESCE(SUM(charged_amount), 0), 2) AS total
     FROM transactions WHERE ${where} AND status = 'completed' AND is_excluded = false`,
    params,
  );
  const transactionTotal = Number(transactionRow?.total ?? 0);
  // The view expands split rows; its total must still equal the direct transaction total.
  const viewRow = await client.get<{ total: string | number }>(
    `SELECT ROUND(COALESCE(SUM(charged_amount), 0), 2) AS total
     FROM category_transactions WHERE ${where} AND status = 'completed' AND is_excluded = false`,
    params,
  );
  const viewTotal = Number(viewRow?.total ?? 0);
  const flowSum = Object.values(flowTotals).reduce((sum, value) => sum + value, 0);

  const report: IntegrityReport = {
    ok:
      foreignKeyViolations === 0 &&
      splitSumMismatches === 0 &&
      splitOnNonExpense === 0 &&
      categoryKindMismatches === 0 &&
      accountMismatches === 0 &&
      Math.abs(viewTotal - transactionTotal) < 0.01,
    workspaceId,
    checkedAt: new Date().toISOString(),
    foreignKeyViolations,
    duplicateGroups,
    splitSumMismatches,
    splitOnNonExpense,
    categoryKindMismatches,
    accountMismatches,
    orphanImportRows,
    orphanJobs,
    stalePending,
    balanceDrift,
    flowTotals,
    flowTotalsMatch: Math.abs(flowSum - transactionTotal) < 0.01,
    transactionTotal,
    viewTotal,
    viewDifference: Math.round((viewTotal - transactionTotal) * 100) / 100,
  };

  recordIntegrityViolations("foreign_key", foreignKeyViolations);
  recordIntegrityViolations("duplicate_groups", duplicateGroups);
  recordIntegrityViolations("split_sums", splitSumMismatches);
  recordIntegrityViolations("split_on_non_expense", splitOnNonExpense);
  recordIntegrityViolations("category_kind", categoryKindMismatches);
  recordIntegrityViolations("account", accountMismatches);
  recordIntegrityViolations("orphan_import", orphanImportRows);
  recordIntegrityViolations("balance_drift", Math.round(balanceDrift));
  return report;
}

/**
 * Only safe, unambiguous fixes: a missing account id, an auto category of the wrong kind, stale
 * pending rows flagged for review, and orphaned job rows. Duplicates and merges are suggestions.
 */
export async function repairIntegrity(
  client: SqlClient,
  workspaceId?: number | null,
): Promise<IntegrityRepairResult>;
export async function repairIntegrity(workspaceId?: number | null): Promise<IntegrityRepairResult>;
export async function repairIntegrity(
  clientOrWorkspace: SqlClient | number | null = null,
  maybeWorkspace: number | null = null,
): Promise<IntegrityRepairResult> {
  if (!clientOrWorkspace || typeof clientOrWorkspace === "number") {
    const legacyClient = v3Database();
    if (!legacyClient) {
      const ws =
        typeof clientOrWorkspace === "number" ? clientOrWorkspace : (maybeWorkspace ?? null);
      return legacy.repairIntegrity(ws);
    }
    return repairIntegrityPg(
      legacyClient,
      typeof clientOrWorkspace === "number" ? clientOrWorkspace : maybeWorkspace,
    );
  }
  return repairIntegrityPg(clientOrWorkspace, maybeWorkspace);
}

async function repairIntegrityPg(
  client: SqlClient,
  workspaceId: number | null = null,
): Promise<IntegrityRepairResult> {
  const ws = workspaceId == null ? null : workspaceId;
  const result = await client.transaction(async (tx) => {
    const accountIds =
      (
        await tx.query(
          `UPDATE transactions t
           SET account_id = s.account_id, updated_at = now()
           FROM (
             SELECT DISTINCT ON (workspace_id, number) workspace_id, number, id AS account_id
             FROM accounts
             ORDER BY workspace_id, number, id
           ) s
           WHERE t.account_id IS NULL
             AND s.workspace_id = t.workspace_id
             AND s.number = t.account_number
             ${ws == null ? "" : "AND t.workspace_id = $1"}
             AND (SELECT COUNT(*) FROM accounts a2
                  WHERE a2.workspace_id = t.workspace_id
                    AND a2.number = t.account_number) = 1`,
          ws == null ? [] : [ws],
        )
      ).rowCount ?? 0;

    const categoryClears =
      (
        await tx.query(
          `UPDATE transactions
           SET category_id = NULL, category_source = NULL, category_origin = 'none',
               needs_review = true, updated_at = now()
           WHERE category_id IS NOT NULL
             ${ws == null ? "" : "AND workspace_id = $1"}
             AND category_origin != 'user'
             AND EXISTS (
               SELECT 1 FROM categories c
               WHERE c.id = transactions.category_id AND c.kind != transactions.kind
                 AND transactions.kind IN ('expense','income')
             )`,
          ws == null ? [] : [ws],
        )
      ).rowCount ?? 0;

    const stalePending =
      (
        await tx.query(
          `UPDATE transactions SET needs_review = true, updated_at = now()
           WHERE status = 'pending' AND needs_review = false
             AND date < now() - interval '${STALE_PENDING_DAYS} days'
             ${ws == null ? "" : "AND workspace_id = $1"}`,
          ws == null ? [] : [ws],
        )
      ).rowCount ?? 0;

    const orphanJobs =
      (
        await tx.query(
          `DELETE FROM jobs
           WHERE workspace_id IS NOT NULL
             AND workspace_id NOT IN (SELECT id FROM workspaces)`,
        )
      ).rowCount ?? 0;
    const orphanAttempts =
      (await tx.query("DELETE FROM job_attempts WHERE job_id NOT IN (SELECT id FROM jobs)"))
        .rowCount ?? 0;

    return { accountIds, categoryClears, stalePending, orphanJobs, orphanAttempts };
  });
  void writeAudit({
    workspaceId: ws,
    actor: "system",
    action: "integrity.repair",
    entityType: "workspace",
    entityId: ws,
    after: result,
  });
  return result;
}
