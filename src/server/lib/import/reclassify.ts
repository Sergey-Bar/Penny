import "server-only";

import {
  getImportAccountKind,
  hasImportCardCoverage,
  hasImportTransferPair,
  listImportReclassifyRows,
  reconcileImportFlows,
  updateImportReclassifiedRow,
  withWorkspaceTransaction,
  type SqlClient,
} from "@penny/db";
import { classifyKind } from "@/lib/import/classify";
import { isCardBill } from "@/lib/import/patterns";
import type { SignConvention } from "@/lib/import/types";
import { requireV3Database } from "@/server/v3/db";

const SAFE_SOURCES = new Set(["default", "sign", "pattern", "sync"]);

/**
 * Re-runs the deterministic classifier on rows whose kind was never confirmed by a human, rule,
 * column or AI. Idempotent: a transfer that already has a pair stays one, and a confirmed row is
 * never touched.
 */
async function reclassifyTransactions(
  workspaceId: number,
  scope: { batchId?: number; accountId?: number } = {},
  client: SqlClient = requireV3Database(),
): Promise<{ checked: number; changed: number }> {
  const workspace = String(workspaceId);
  const rows = await listImportReclassifyRows(client, workspace, scope);
  let checked = 0;
  let changed = 0;
  await withWorkspaceTransaction(client, { workspaceId: workspace }, async (tx) => {
    for (const row of rows) {
      if (!SAFE_SOURCES.has(row.kindSource)) continue;
      // A row the household categorized itself is a human decision even if its kind came from sign.
      if (row.categoryOrigin === "user") continue;
      checked++;
      const accountKind =
        row.accountId == null
          ? "bank"
          : ((await getImportAccountKind(tx, workspace, row.accountId)) ?? "bank");
      // Stored card rows are already normalized: charges are negative and refunds positive.
      const signConvention: SignConvention = accountKind === "card" ? "cardNegative" : "bankSigned";
      const result = classifyKind({
        description: row.description,
        rawSigned: row.chargedAmount,
        amount: Math.abs(row.chargedAmount),
        explicitKind: "auto",
        accountKind,
        signConvention,
        hasCardCoverage: isCardBill(row.description)
          ? await hasImportCardCoverage(tx, workspace, {
              id: row.id,
              date: row.date,
              amount: row.chargedAmount,
            })
          : false,
        hasTransferPair: await hasImportTransferPair(tx, workspace, {
          id: row.id,
          accountId: row.accountId,
          accountNumber: row.accountNumber,
          date: row.date,
          amount: row.chargedAmount,
          currency: row.currency,
        }),
        allPositive: false,
      });
      const changedKind = result.kind !== row.kind;
      const clearCategory =
        result.kind === "transfer" && row.categoryId != null && row.categoryOrigin !== "user";
      if (!changedKind && !clearCategory && result.needsReview === false) continue;
      await updateImportReclassifiedRow(tx, workspace, row.id, {
        kind: result.kind,
        kindSource: result.kindSource === "user" ? "pattern" : result.kindSource,
        needsReview: result.needsReview,
        clearCategory,
      });
      if (changedKind || clearCategory) changed++;
    }
  });

  // Pairing writes flow_type and the transfer links; it must run after the kinds settle.
  await reconcileImportFlows(client, workspace);
  return { checked, changed };
}

export async function reclassifyBatch(
  workspaceId: number,
  batchId: number,
  client: SqlClient = requireV3Database(),
): Promise<{ checked: number; changed: number }> {
  return reclassifyTransactions(workspaceId, { batchId }, client);
}

/** The workspace enablement job: re-check every row whose kind was never confirmed. */
export async function reclassifyWorkspace(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<{ checked: number; changed: number }> {
  return reclassifyTransactions(workspaceId, {}, client);
}
