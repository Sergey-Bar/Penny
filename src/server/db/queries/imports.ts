import "server-only";

import fs from "node:fs/promises";
import {
  cleanDependenciesForTransactions,
  createImportBatch as createImportBatchInDb,
  createLegacySyncRun as createLegacySyncRunInDb,
  deleteImportBatch as deleteImportBatchInDb,
  deleteImportedTransaction as deleteImportedTransactionInDb,
  deleteFileImport as deleteFileImportInDb,
  deleteSheetImport as deleteSheetImportInDb,
  deletePendingFileCleanup,
  failPendingFileCleanup,
  finalizeBatch as finalizeBatchInDb,
  findBatchBySha as findBatchByShaInDb,
  findBatchBySyncRun as findBatchBySyncRunInDb,
  findGroupBatch as findGroupBatchInDb,
  getBatchByClientToken as getBatchByClientTokenInDb,
  getImportBatch as getImportBatchInDb,
  getImportProfileRow as getImportProfileRowInDb,
  getPendingFile as getPendingFileInDb,
  insertBatchRow as insertBatchRowInDb,
  insertFileImport as insertFileImportInDb,
  learnMerchantMemoryForBatch as learnMerchantMemoryForBatchInDb,
  listFileImports as listFileImportsInDb,
  listGroupBatches as listGroupBatchesInDb,
  listImportBatchRows as listImportBatchRowsInDb,
  listImportBatches as listImportBatchesInDb,
  listImportProfileRows as listImportProfileRowsInDb,
  listPendingFileCleanup,
  listPendingFiles as listPendingFilesInDb,
  putImportProfileRow as putImportProfileRowInDb,
  receiptPathFor,
  recordImportAudit as recordImportAuditInDb,
  resolveBatchId as resolveBatchIdInDb,
  setBatchPostCommitStatus as setBatchPostCommitStatusInDb,
  setPendingStatus as setPendingStatusInDb,
  storedImportCandidates as storedImportCandidatesInDb,
  upsertPendingFile as upsertPendingFileInDb,
  type BatchRef,
  type BatchStatus,
  type CreateBatchInput,
  type DeleteBatchResult,
  type ImportBatch,
  type ImportBatchRow,
  type ImportOrigin,
  type PendingFile,
  type PendingStatus,
  type SqlClient,
  type StoredImportCandidate,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { detectKind } from "@/server/lib/transfers";

export type {
  BatchRef,
  BatchStatus,
  CreateBatchInput,
  DeleteBatchResult,
  ImportBatch,
  ImportBatchRow,
  ImportOrigin,
  PendingFile,
  PendingStatus,
  StoredImportCandidate,
};

/** A matching legacy sync_runs row, so transactions.sync_run_id (NOT NULL) keeps working. */
export async function createLegacySyncRun(
  workspaceId: number,
  fileName: string | null,
  provider = "file",
  client: SqlClient = requireV3Database(),
): Promise<number> {
  return createLegacySyncRunInDb(client, String(workspaceId), fileName, provider);
}

export async function createImportBatch(
  input: CreateBatchInput & { workspaceId: number },
  client: SqlClient = requireV3Database(),
): Promise<number> {
  return createImportBatchInDb(client, String(input.workspaceId), input);
}

export async function insertBatchRow(
  input: {
    workspaceId?: number;
    batchId: number;
    transactionId: number | null;
    rowIndex: number;
    status: ImportBatchRow["status"];
    reasonCode?: string | null;
    reasonDetail?: string | null;
    rawJson?: string | null;
  },
  client: SqlClient = requireV3Database(),
): Promise<void> {
  let workspaceId = input.workspaceId;
  if (workspaceId == null) {
    const batch = await client.get<{ workspaceId: string }>(
      'SELECT workspace_id::text AS "workspaceId" FROM import_batches WHERE id = $1',
      [input.batchId],
    );
    workspaceId = Number(batch?.workspaceId ?? 0);
  }
  await insertBatchRowInDb(client, String(workspaceId), input);
}

export async function finalizeBatch(
  workspaceId: number,
  id: number,
  counts: { added: number; duplicates: number; skipped: number; errors: number },
  status: BatchStatus = counts.errors > 0 && counts.added === 0 ? "failed" : "saved",
  client: SqlClient = requireV3Database(),
): Promise<void> {
  await finalizeBatchInDb(client, String(workspaceId), id, counts, status);
}

export async function setBatchPostCommitStatus(
  workspaceId: number,
  id: number,
  status: ImportBatch["postCommitStatus"],
  error: string | null = null,
  client: SqlClient = requireV3Database(),
): Promise<void> {
  await setBatchPostCommitStatusInDb(client, String(workspaceId), id, status, error);
}

/**
 * Relearn the merchant memory a batch represents. Idempotent: the mapping upsert and hit
 * recount can run again after a crash or a client-token replay without double-writing rows.
 */
export async function learnMerchantMemoryForBatch(
  workspaceId: number,
  batchId: number,
  options: { incrementHits?: boolean } = {},
  client: SqlClient = requireV3Database(),
): Promise<number> {
  return learnMerchantMemoryForBatchInDb(client, String(workspaceId), batchId, options);
}

export async function getImportBatch(
  workspaceId: number,
  id: number,
  client: SqlClient = requireV3Database(),
): Promise<ImportBatch | null> {
  return getImportBatchInDb(client, String(workspaceId), id);
}

export async function getBatchByClientToken(
  workspaceId: number,
  token: string,
  client: SqlClient = requireV3Database(),
): Promise<ImportBatch | null> {
  return getBatchByClientTokenInDb(client, String(workspaceId), token);
}

export async function findBatchBySyncRun(
  workspaceId: number,
  syncRunId: number,
  client: SqlClient = requireV3Database(),
): Promise<ImportBatch | null> {
  return findBatchBySyncRunInDb(client, String(workspaceId), syncRunId);
}

export async function findBatchBySha(
  workspaceId: number,
  sha: string,
  accountId?: number | null,
  client: SqlClient = requireV3Database(),
): Promise<ImportBatch | null> {
  return findBatchByShaInDb(client, String(workspaceId), sha, accountId);
}

export async function listImportBatchRows(
  workspaceId: number,
  batchId: number,
  client: SqlClient = requireV3Database(),
): Promise<ImportBatchRow[]> {
  return listImportBatchRowsInDb(client, String(workspaceId), batchId);
}

export async function listImportBatches(
  workspaceId: number,
  limit = 50,
  client: SqlClient = requireV3Database(),
): Promise<(ImportBatch & { accountLabel: string | null; groupCount: number })[]> {
  return listImportBatchesInDb(client, String(workspaceId), limit);
}

/**
 * Resolve a batch reference. A plain number or `batch-<id>` is a v2 batch ID only.
 * Legacy ids must say so: `sync-<id>` for a sync_run and `sheet-<id>` for a sheet import.
 * The namespace is what stops a legacy sync-run id from resolving to the same-numbered batch.
 */
export async function resolveBatchId(
  workspaceId: number,
  ref: BatchRef,
  client: SqlClient = requireV3Database(),
): Promise<number | null> {
  return resolveBatchIdInDb(client, String(workspaceId), ref);
}

interface LegacyStatement {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): { changes: number };
}

interface LegacyDatabase {
  prepare(sql: string): LegacyStatement;
}

function isLegacyDatabase(value: unknown): value is LegacyDatabase {
  return (
    typeof value === "object" &&
    value != null &&
    typeof (value as { prepare?: unknown }).prepare === "function"
  );
}

/**
 * Children of a transaction that must go with it. Receipt files are queued for the post-commit
 * sweeper, so every deletion path (manual trash, purge, sheet undo and both import undos) shares
 * one cleanup loop. Passing a legacy SQLite handle keeps the old synchronous path intact for the
 * remaining SQLite callers; without it the cleanup runs in PostgreSQL.
 */
export function cleanDependencies(
  workspaceId: number,
  ids: number[],
  database: LegacyDatabase,
): void;
export function cleanDependencies(
  workspaceId: number,
  ids: number[],
  client?: SqlClient | LegacyDatabase,
): Promise<void> | void;
export function cleanDependencies(
  workspaceId: number,
  ids: number[],
  client: SqlClient | LegacyDatabase = requireV3Database(),
): Promise<void> | void {
  if (ids.length === 0) return isLegacyDatabase(client) ? undefined : Promise.resolve();
  if (isLegacyDatabase(client)) {
    const receipts = client.prepare(
      `SELECT id, transaction_id AS transactionId, file_name AS fileName
       FROM transaction_receipts WHERE workspace_id = ? AND transaction_id = ?`,
    );
    const deleteReceipt = client.prepare(
      "DELETE FROM transaction_receipts WHERE workspace_id = ? AND id = ?",
    );
    const queueCleanup = client.prepare(
      "INSERT OR IGNORE INTO pending_file_cleanup (path) VALUES (?)",
    );
    for (const id of ids) {
      for (const receipt of receipts.all(workspaceId, id) as {
        id: number;
        transactionId: number;
        fileName: string;
      }[]) {
        deleteReceipt.run(workspaceId, receipt.id);
        const file = receiptPathFor(workspaceId, {
          id: receipt.id,
          transactionId: receipt.transactionId,
          fileName: receipt.fileName,
          originalName: receipt.fileName,
          mime: "",
          size: 0,
          uploadedAt: "",
        });
        if (file) queueCleanup.run(file);
      }
    }
    const CHUNK = 5000;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const placeholders = chunk.map(() => "?").join(",");
      client
        .prepare(
          `DELETE FROM expense_shares WHERE workspace_id = ? AND transaction_id IN (${placeholders})`,
        )
        .run(workspaceId, ...chunk);
      client
        .prepare(
          `DELETE FROM flow_matches WHERE workspace_id = ? AND (primary_txn_id IN (${placeholders}) OR other_txn_id IN (${placeholders}))`,
        )
        .run(workspaceId, ...chunk, ...chunk);
      client
        .prepare(`DELETE FROM sheet_import_rows WHERE transaction_id IN (${placeholders})`)
        .run(...chunk);
    }
    return undefined;
  }
  return cleanDependenciesForTransactions(client, String(workspaceId), ids);
}

async function processFileCleanupNow(workspaceId: number, client: SqlClient): Promise<void> {
  try {
    const pending = await listPendingFileCleanup(client, String(workspaceId), 200);
    for (const item of pending) {
      try {
        await fs.unlink(item.path);
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== "ENOENT") {
          await failPendingFileCleanup(
            client,
            String(workspaceId),
            item.id,
            error instanceof Error ? error.message.slice(0, 200) : "unlink failed",
          ).catch(() => {});
          continue;
        }
      }
      await deletePendingFileCleanup(client, String(workspaceId), item.id).catch(() => {});
    }
  } catch {
    // Best effort, matching the legacy post-commit sweeper.
  }
}

/** Undo one batch or one chunk. `group` removes every chunk of a large file together. */
export async function deleteImportBatch(
  workspaceId: number,
  batchId: number,
  options: { group?: boolean } = {},
  client: SqlClient = requireV3Database(),
): Promise<DeleteBatchResult> {
  const result = await deleteImportBatchInDb(client, String(workspaceId), batchId, options);
  if (result.removed > 0) await processFileCleanupNow(workspaceId, client);
  return result;
}

/** Per-row delete from the transactions list. Synced rows are hidden, not deleted. */
export async function deleteImportedTransaction(
  workspaceId: number,
  id: number,
  client: SqlClient = requireV3Database(),
): Promise<"deleted" | "hidden" | "missing"> {
  const result = await deleteImportedTransactionInDb(client, String(workspaceId), id);
  if (result === "deleted") await processFileCleanupNow(workspaceId, client);
  return result;
}

export async function listPendingFiles(
  workspaceId: number,
  status: PendingStatus | "all" = "pending",
  client: SqlClient = requireV3Database(),
): Promise<PendingFile[]> {
  return listPendingFilesInDb(client, String(workspaceId), status);
}

export async function upsertPendingFile(
  input: {
    workspaceId: number;
    path: string;
    fileName: string;
    fileSha256: string | null;
    size: number;
    mtimeMs: number;
    detectedFormat: string | null;
    reasonCode: string | null;
    status?: PendingStatus;
  },
  client: SqlClient = requireV3Database(),
): Promise<number> {
  return upsertPendingFileInDb(client, String(input.workspaceId), input);
}

export async function setPendingStatus(
  workspaceId: number,
  id: number,
  status: PendingStatus,
  client: SqlClient = requireV3Database(),
): Promise<void> {
  await setPendingStatusInDb(client, String(workspaceId), id, status);
}

export async function getPendingFile(
  workspaceId: number,
  id: number,
  client: SqlClient = requireV3Database(),
): Promise<PendingFile | null> {
  return getPendingFileInDb(client, String(workspaceId), id);
}

export async function getImportProfileRow(
  workspaceId: number,
  key: string,
  client: SqlClient = requireV3Database(),
): Promise<string | null> {
  return getImportProfileRowInDb(client, String(workspaceId), key);
}

export async function putImportProfileRow(
  workspaceId: number,
  key: string,
  json: string,
  client: SqlClient = requireV3Database(),
): Promise<void> {
  await putImportProfileRowInDb(client, String(workspaceId), key, json);
}

export async function listImportProfileRows(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<{ key: string; json: string }[]> {
  return listImportProfileRowsInDb(client, String(workspaceId));
}

/** Stored rows of one account within a date range, for the duplicate scorer. */
export async function storedImportCandidates(
  workspaceId: number,
  accountId: number,
  accountNumber: string,
  from: string,
  to: string,
  client: SqlClient = requireV3Database(),
): Promise<StoredImportCandidate[]> {
  return storedImportCandidatesInDb(
    client,
    String(workspaceId),
    accountId,
    accountNumber,
    from,
    to,
  );
}

export async function findGroupBatch(
  workspaceId: number,
  groupId: string,
  client: SqlClient = requireV3Database(),
): Promise<ImportBatch | null> {
  return findGroupBatchInDb(client, String(workspaceId), groupId);
}

export async function listGroupBatches(
  workspaceId: number,
  groupId: string,
  client: SqlClient = requireV3Database(),
): Promise<ImportBatch[]> {
  return listGroupBatchesInDb(client, String(workspaceId), groupId);
}

export async function listFileImports(
  workspaceId: number,
  limit = 50,
  client: SqlClient = requireV3Database(),
): Promise<
  {
    id: number;
    ref: string;
    undoRef: string;
    createdAt: string;
    fileName: string | null;
    account: string;
    rows: number;
  }[]
> {
  return listFileImportsInDb(client, String(workspaceId), limit);
}

export async function deleteFileImport(
  workspaceId: number,
  batchId: number,
  client: SqlClient = requireV3Database(),
): Promise<number> {
  const removed = await deleteFileImportInDb(client, String(workspaceId), batchId);
  if (removed > 0) await processFileCleanupNow(workspaceId, client);
  return removed;
}

export async function deleteSheetImport(
  workspaceId: number,
  importId: number,
  client: SqlClient = requireV3Database(),
): Promise<number> {
  const removed = await deleteSheetImportInDb(client, String(workspaceId), importId);
  if (removed > 0) await processFileCleanupNow(workspaceId, client);
  return removed;
}

export async function recordImportAudit(
  workspaceId: number,
  action: string,
  entityType: string,
  entityId: number | string,
  after: Record<string, unknown> | null,
  client: SqlClient = requireV3Database(),
): Promise<void> {
  await recordImportAuditInDb(
    client,
    String(workspaceId),
    action,
    entityType,
    entityId,
    null,
    after,
  );
}

export async function insertFileImport(
  workspaceId: number,
  account: string,
  rows: {
    date: string;
    description: string;
    amount: number;
    seq: number;
    possibleDuplicate?: boolean;
  }[],
  source: "bank" | "card" = "bank",
  fileName: string | null = null,
  currency = "ILS",
  client: SqlClient = requireV3Database(),
): Promise<{ batchId: number; added: number }> {
  return insertFileImportInDb(client, String(workspaceId), {
    account,
    rows,
    source,
    fileName,
    currency,
    kindFor: (description, amount, cardExplainsBill) =>
      detectKind(description, source === "card" ? "isracard" : "hapoalim", amount, {
        cardExplainsBill,
      }),
  });
}
