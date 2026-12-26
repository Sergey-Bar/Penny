// Import batches, pending files, profiles, receipts, sheet saves and import account helpers.

import crypto from "node:crypto";
import path from "node:path";
import {
  normalizeMerchant,
  normalizeMerchantV1,
  normalizeMerchantV2,
} from "@penny/core/merchant-normalize";
import { parseHousehold } from "@penny/core/household";
import { inWorkspace, type SqlClient, type SqlValue } from "../client";

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

export type ImportOrigin = "upload" | "paste" | "folder" | "text" | "document" | "sheet";
export type BatchStatus = "saved" | "partial" | "undone" | "failed";

export interface ImportBatch {
  id: number;
  workspaceId: number;
  accountId: number | null;
  syncRunId: number | null;
  legacySheetImportId: number | null;
  groupId: string | null;
  chunkIndex: number | null;
  origin: ImportOrigin;
  fileName: string | null;
  fileSha256: string | null;
  fileSize: number | null;
  sourceFormat: string | null;
  profileFingerprint: string | null;
  mappingJson: string | null;
  headerJson: string | null;
  status: BatchStatus;
  added: number;
  duplicates: number;
  skipped: number;
  errors: number;
  balanceAsOf: string | null;
  balanceValue: number | null;
  clientToken: string | null;
  postCommitStatus: "pending" | "running" | "completed" | "failed";
  postCommitError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ImportBatchRow {
  id: number;
  batchId: number;
  transactionId: number | null;
  rowIndex: number;
  status: "added" | "duplicate" | "skipped" | "error" | "possibleDuplicate" | "adopted";
  reasonCode: string | null;
  reasonDetail: string | null;
  rawJson: string | null;
  createdAt: string;
}

export interface ImportAccount {
  id: number;
  workspaceId: number;
  provider: string;
  kind: "bank" | "card" | "other";
  number: string;
  label: string;
  currency: string;
  isManual: boolean;
  archived: boolean;
  ownershipSharePct: number;
  origin: string;
  createdAt: string;
  updatedAt: string;
}

export interface ImportAccountBalanceRow {
  accountId: number;
  provider: string;
  accountNumber: string;
  balance: number;
  source: string;
  asOf: string | null;
  updatedAt: string;
}

export interface ResolvedImportAccount {
  account: ImportAccount;
  created: boolean;
  ambiguous: boolean;
  candidates: ImportAccount[];
}

export interface MergeImportAccountsResult {
  ok: boolean;
  reason?: "not-found" | "same-account" | "kind-mismatch";
  moved?: number;
}

export interface ImportCategory {
  id: number;
  parentId: number | null;
  name: string;
  key: string | null;
  color: string;
  icon: string | null;
  kind: "expense" | "income";
  budgetMode: string;
  description: string | null;
  needType: string | null;
  costType: string | null;
  vatDeductible: boolean;
}

export interface ImportMerchantMapping {
  merchantKey: string;
  categoryId: number;
  kind: "expense" | "income";
  source: "user" | "approved-ai";
}

export interface ImportRuleRow {
  id: number;
  field: "merchant" | "amount" | "account";
  op: "contains" | "equals" | "regex" | "gt" | "lt";
  value: string;
  categoryId?: number;
  kind?: "expense" | "income" | "transfer";
}

export interface StoredImportCandidate {
  id: number;
  accountId: number;
  date: string;
  description: string;
  signedAmount: number;
  identifier: string | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  dedupHash: string;
  dedupSequence: number;
}

export type PendingStatus = "pending" | "imported" | "ignored" | "failed";

export interface PendingFile {
  id: number;
  workspaceId: number;
  path: string;
  fileName: string;
  fileSha256: string | null;
  size: number;
  mtimeMs: number;
  detectedFormat: string | null;
  reasonCode: string | null;
  status: PendingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Receipt {
  id: number;
  transactionId: number;
  fileName: string;
  originalName: string;
  mime: string;
  size: number;
  uploadedAt: string;
}

export interface ImportTransactionInsert {
  accountNumber: string;
  accountId: number;
  date: string;
  processedDate: string;
  originalAmount: number;
  originalCurrency: string;
  chargedAmount: number;
  chargedCurrency: string;
  description: string;
  memo: string | null;
  type: "normal" | "installments";
  identifier: string | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  categoryId: number | null;
  categorySource: "ai" | "user" | null;
  provider: string;
  syncRunId: number;
  dedupHash: string;
  dedupHashLegacy: string;
  dedupSequence: number;
  kind: "expense" | "income" | "transfer";
  needsReview: boolean;
  businessSharePct: number;
  owner: string | null;
  origin: "file" | "manual";
  importBatchId: number;
  importRowIndex: number;
  kindSource: string;
  memoSource: string;
  categoryOrigin: string;
  merchantKey: string;
  tags: string[];
}

export interface SheetInsertRow {
  date: string;
  description: string;
  amount: number;
  kind: "expense" | "income";
  categoryId: number | null;
  tags: string[];
  owner: string | null;
  businessSharePct: number;
  memo: string | null;
}

export interface SheetManualInput {
  kind: "expense" | "income";
  amount: number;
  date: string;
  description: string;
  categoryId: number | null;
  account: string;
  memo: string | null;
  tags: string[];
  owner: string | null;
  businessSharePct: number;
}

export const RECEIPT_MIME = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
export const MAX_RECEIPT_FILE = 40 * 1024 * 1024;

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, $3, $4, $5, $6)`,
    [
      workspaceId,
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

export async function recordImportAudit(
  client: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await inWorkspace(client, workspaceId, (tx) =>
    audit(tx, workspaceId, action, entityType, entityId, before, after),
  );
}

const BATCH_COLUMNS = `id::text AS id, workspace_id::text AS "workspaceId",
  account_id::text AS "accountId", sync_run_id::text AS "syncRunId",
  legacy_sheet_import_id::text AS "legacySheetImportId", group_id AS "groupId",
  chunk_index AS "chunkIndex", origin, file_name AS "fileName",
  file_sha256 AS "fileSha256", file_size AS "fileSize", source_format AS "sourceFormat",
  profile_fingerprint AS "profileFingerprint", mapping_json::text AS "mappingJson",
  header_json::text AS "headerJson", status, added, duplicates, skipped, errors,
  balance_as_of AS "balanceAsOf", balance_value::text AS "balanceValue",
  client_token AS "clientToken", post_commit_status AS "postCommitStatus",
  post_commit_error AS "postCommitError",
  to_char(created_at, 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
  to_char(updated_at, 'YYYY-MM-DD HH24:MI:SS') AS "updatedAt"`;

interface RawBatch {
  id: string;
  workspaceId: string;
  accountId: string | null;
  syncRunId: string | null;
  legacySheetImportId: string | null;
  groupId: string | null;
  chunkIndex: number | null;
  origin: ImportOrigin;
  fileName: string | null;
  fileSha256: string | null;
  fileSize: number | null;
  sourceFormat: string | null;
  profileFingerprint: string | null;
  mappingJson: string | null;
  headerJson: string | null;
  status: BatchStatus;
  added: number;
  duplicates: number;
  skipped: number;
  errors: number;
  balanceAsOf: string | null;
  balanceValue: string | null;
  clientToken: string | null;
  postCommitStatus: ImportBatch["postCommitStatus"];
  postCommitError: string | null;
  createdAt: string;
  updatedAt: string;
}

const batchOf = (row: RawBatch): ImportBatch => ({
  id: toNumber(row.id),
  workspaceId: toNumber(row.workspaceId),
  accountId: row.accountId == null ? null : toNumber(row.accountId),
  syncRunId: row.syncRunId == null ? null : toNumber(row.syncRunId),
  legacySheetImportId: row.legacySheetImportId == null ? null : toNumber(row.legacySheetImportId),
  groupId: row.groupId,
  chunkIndex: row.chunkIndex,
  origin: row.origin,
  fileName: row.fileName,
  fileSha256: row.fileSha256,
  fileSize: row.fileSize,
  sourceFormat: row.sourceFormat,
  profileFingerprint: row.profileFingerprint,
  mappingJson: row.mappingJson,
  headerJson: row.headerJson,
  status: row.status,
  added: row.added,
  duplicates: row.duplicates,
  skipped: row.skipped,
  errors: row.errors,
  balanceAsOf: row.balanceAsOf,
  balanceValue: row.balanceValue == null ? null : toNumber(row.balanceValue),
  clientToken: row.clientToken,
  postCommitStatus: row.postCommitStatus,
  postCommitError: row.postCommitError,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

async function getImportBatchIn(
  tx: SqlClient,
  workspaceId: string,
  id: number,
): Promise<ImportBatch | null> {
  const row = await tx.get<RawBatch>(
    `SELECT ${BATCH_COLUMNS} FROM import_batches WHERE workspace_id = $1 AND id = $2`,
    [workspaceId, id],
  );
  return row ? batchOf(row) : null;
}

export async function createLegacySyncRun(
  client: SqlClient,
  workspaceId: string,
  fileName: string | null,
  provider = "file",
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date, file_name)
       VALUES ($1, $2, now(), now(), 'completed', '1970-01-01', $3)
       RETURNING id::text AS id`,
      [workspaceId, provider, fileName],
    );
    const id = toNumber(row?.id ?? 0);
    await audit(tx, workspaceId, "import.sync_run.create", "sync_runs", id, null, {
      provider,
      fileName,
    });
    return id;
  });
}

export interface CreateBatchInput {
  accountId: number | null;
  syncRunId: number | null;
  origin: ImportOrigin;
  fileName?: string | null;
  fileSha256?: string | null;
  fileSize?: number | null;
  sourceFormat?: string | null;
  profileFingerprint?: string | null;
  mappingJson?: string | null;
  headerJson?: string | null;
  groupId?: string | null;
  chunkIndex?: number | null;
  clientToken?: string | null;
  status?: BatchStatus;
  postCommitStatus?: ImportBatch["postCommitStatus"];
  balanceAsOf?: string | null;
  balanceValue?: number | null;
}

export async function createImportBatch(
  client: SqlClient,
  workspaceId: string,
  input: CreateBatchInput,
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO import_batches
         (workspace_id, account_id, sync_run_id, origin, file_name, file_sha256, file_size, source_format,
          profile_fingerprint, mapping_json, header_json, group_id, chunk_index, client_token, status,
          post_commit_status, balance_as_of, balance_value)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13, $14, $15, $16, $17, $18)
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.accountId,
        input.syncRunId,
        input.origin,
        input.fileName ?? null,
        input.fileSha256 ?? null,
        input.fileSize ?? null,
        input.sourceFormat ?? null,
        input.profileFingerprint ?? null,
        input.mappingJson ?? null,
        input.headerJson ?? null,
        input.groupId ?? null,
        input.chunkIndex ?? null,
        input.clientToken ?? null,
        input.status ?? "saved",
        input.postCommitStatus ?? "completed",
        input.balanceAsOf ?? null,
        input.balanceValue ?? null,
      ],
    );
    const id = toNumber(row?.id ?? 0);
    await audit(tx, workspaceId, "import.batch.create", "import_batches", id, null, {
      origin: input.origin,
      fileName: input.fileName ?? null,
      groupId: input.groupId ?? null,
    });
    return id;
  });
}

export async function insertBatchRow(
  client: SqlClient,
  workspaceId: string,
  input: {
    batchId: number;
    transactionId: number | null;
    rowIndex: number;
    status: ImportBatchRow["status"];
    reasonCode?: string | null;
    reasonDetail?: string | null;
    rawJson?: string | null;
  },
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    const owned = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM import_batches WHERE workspace_id = $1 AND id = $2",
      [workspaceId, input.batchId],
    );
    if (!owned) return;
    await tx.query(
      `INSERT INTO import_batch_rows
         (batch_id, transaction_id, row_index, status, reason_code, reason_detail, raw_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       ON CONFLICT (batch_id, row_index) DO UPDATE SET
         transaction_id = EXCLUDED.transaction_id,
         status = EXCLUDED.status,
         reason_code = EXCLUDED.reason_code,
         reason_detail = EXCLUDED.reason_detail,
         raw_json = EXCLUDED.raw_json`,
      [
        input.batchId,
        input.transactionId,
        input.rowIndex,
        input.status,
        input.reasonCode ?? null,
        input.reasonDetail ?? null,
        input.rawJson ?? null,
      ],
    );
  });
}

export async function finalizeBatch(
  client: SqlClient,
  workspaceId: string,
  id: number,
  counts: { added: number; duplicates: number; skipped: number; errors: number },
  status: BatchStatus = counts.errors > 0 && counts.added === 0 ? "failed" : "saved",
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `UPDATE import_batches
          SET added = $3, duplicates = $4, skipped = $5, errors = $6, status = $7, updated_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, counts.added, counts.duplicates, counts.skipped, counts.errors, status],
    );
  });
}

export async function setBatchPostCommitStatus(
  client: SqlClient,
  workspaceId: string,
  id: number,
  status: ImportBatch["postCommitStatus"],
  error: string | null = null,
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `UPDATE import_batches SET post_commit_status = $3, post_commit_error = $4, updated_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, status, error],
    );
  });
}

export async function getImportBatch(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<ImportBatch | null> {
  return inWorkspace(client, workspaceId, (tx) => getImportBatchIn(tx, workspaceId, id));
}

export async function getBatchByClientToken(
  client: SqlClient,
  workspaceId: string,
  token: string,
): Promise<ImportBatch | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<RawBatch>(
      `SELECT ${BATCH_COLUMNS} FROM import_batches WHERE workspace_id = $1 AND client_token = $2`,
      [workspaceId, token],
    );
    return row ? batchOf(row) : null;
  });
}

export async function findBatchBySyncRun(
  client: SqlClient,
  workspaceId: string,
  syncRunId: number,
): Promise<ImportBatch | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<RawBatch>(
      `SELECT ${BATCH_COLUMNS} FROM import_batches WHERE workspace_id = $1 AND sync_run_id = $2`,
      [workspaceId, syncRunId],
    );
    return row ? batchOf(row) : null;
  });
}

export async function findBatchBySha(
  client: SqlClient,
  workspaceId: string,
  sha: string,
  accountId?: number | null,
): Promise<ImportBatch | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row =
      accountId == null
        ? await tx.get<RawBatch>(
            `SELECT ${BATCH_COLUMNS} FROM import_batches
              WHERE workspace_id = $1 AND file_sha256 = $2 AND status <> 'undone'
              ORDER BY id DESC LIMIT 1`,
            [workspaceId, sha],
          )
        : await tx.get<RawBatch>(
            `SELECT ${BATCH_COLUMNS} FROM import_batches
              WHERE workspace_id = $1 AND file_sha256 = $2 AND account_id = $3 AND status <> 'undone'
              ORDER BY id DESC LIMIT 1`,
            [workspaceId, sha, accountId],
          );
    return row ? batchOf(row) : null;
  });
}

export async function listImportBatchRows(
  client: SqlClient,
  workspaceId: string,
  batchId: number,
): Promise<ImportBatchRow[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      batchId: string;
      transactionId: string | null;
      rowIndex: number;
      status: ImportBatchRow["status"];
      reasonCode: string | null;
      reasonDetail: string | null;
      rawJson: string | null;
      createdAt: string;
    }>(
      `SELECT r.id::text AS id, r.batch_id::text AS "batchId",
              r.transaction_id::text AS "transactionId", r.row_index AS "rowIndex",
              r.status, r.reason_code AS "reasonCode", r.reason_detail AS "reasonDetail",
              r.raw_json::text AS "rawJson",
              to_char(r.created_at, 'YYYY-MM-DD HH24:MI:SS') AS "createdAt"
         FROM import_batch_rows r
         JOIN import_batches b ON b.id = r.batch_id AND b.workspace_id = $1
        WHERE r.batch_id = $2 ORDER BY r.row_index`,
      [workspaceId, batchId],
    );
    return rows.map((row) => ({
      ...row,
      id: toNumber(row.id),
      batchId: toNumber(row.batchId),
      transactionId: row.transactionId == null ? null : toNumber(row.transactionId),
    }));
  });
}

export async function listImportBatches(
  client: SqlClient,
  workspaceId: string,
  limit = 50,
): Promise<(ImportBatch & { accountLabel: string | null; groupCount: number })[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<RawBatch & { accountLabel: string | null; groupCount: string }>(
      `SELECT ${BATCH_COLUMNS},
              (SELECT label FROM accounts a WHERE a.id = import_batches.account_id) AS "accountLabel",
              (SELECT COUNT(*) FROM import_batches b2 WHERE b2.workspace_id = import_batches.workspace_id
                 AND b2.group_id = import_batches.group_id)::text AS "groupCount"
         FROM import_batches WHERE workspace_id = $1 ORDER BY id DESC LIMIT $2`,
      [workspaceId, limit],
    );
    return rows.map((row) => ({
      ...batchOf(row),
      accountLabel: row.accountLabel,
      groupCount: toNumber(row.groupCount),
    }));
  });
}

export type BatchRef = number | string;

export async function resolveBatchId(
  client: SqlClient,
  workspaceId: string,
  ref: BatchRef,
): Promise<number | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    let kind: "batch" | "sync" | "sheet" = "batch";
    let id: number;
    if (typeof ref === "number") {
      if (!Number.isInteger(ref) || ref <= 0) return null;
      id = ref;
    } else {
      const value = ref.trim();
      const match = /^(batch-|sync-|sheet-)?(\d+)$/.exec(value);
      if (!match) return null;
      if (match[1] === "sync-") kind = "sync";
      else if (match[1] === "sheet-") kind = "sheet";
      id = Number(match[2]);
      if (!Number.isInteger(id) || id <= 0) return null;
    }
    if (kind === "batch") {
      const row = await tx.get<{ id: string }>(
        "SELECT id::text AS id FROM import_batches WHERE workspace_id = $1 AND id = $2",
        [workspaceId, id],
      );
      return row ? toNumber(row.id) : null;
    }
    if (kind === "sync") {
      const row = await tx.get<{ id: string }>(
        `SELECT id::text AS id FROM import_batches
          WHERE workspace_id = $1 AND sync_run_id = $2 ORDER BY id DESC LIMIT 1`,
        [workspaceId, id],
      );
      return row ? toNumber(row.id) : null;
    }
    const row = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM import_batches
        WHERE workspace_id = $1 AND legacy_sheet_import_id = $2`,
      [workspaceId, id],
    );
    return row ? toNumber(row.id) : null;
  });
}

export async function storedImportCandidates(
  client: SqlClient,
  workspaceId: string,
  accountId: number,
  accountNumber: string,
  from: string,
  to: string,
): Promise<StoredImportCandidate[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      accountId: string;
      date: string;
      description: string;
      signedAmount: string;
      identifier: string | null;
      installmentNumber: number | null;
      installmentTotal: number | null;
      dedupHash: string;
      dedupSequence: number;
    }>(
      `SELECT t.id::text AS id, a.id::text AS "accountId", to_char(t.date, 'YYYY-MM-DD') AS date,
              t.description, t.charged_amount::text AS "signedAmount", t.identifier,
              t.installment_number AS "installmentNumber", t.installment_total AS "installmentTotal",
              t.dedup_hash AS "dedupHash", t.dedup_sequence AS "dedupSequence"
         FROM accounts a JOIN transactions t ON t.workspace_id = a.workspace_id
        WHERE a.workspace_id = $1 AND a.id = $2
          AND (t.account_id = a.id OR (
            t.account_id IS NULL AND t.account_number = $3 AND t.account_number = a.number
            AND t.provider = a.provider AND NOT EXISTS (
              SELECT 1 FROM accounts other
               WHERE other.workspace_id = a.workspace_id AND other.number = a.number
                 AND other.provider = a.provider AND other.id <> a.id
            )
          ))
          AND t.date BETWEEN $4::date - 1 AND $5::date + 1
        ORDER BY t.id`,
      [workspaceId, accountId, accountNumber, from, to],
    );
    return rows.map((row) => ({
      id: toNumber(row.id),
      accountId: toNumber(row.accountId),
      date: row.date,
      description: row.description,
      signedAmount: toNumber(row.signedAmount),
      identifier: row.identifier,
      installmentNumber: row.installmentNumber,
      installmentTotal: row.installmentTotal,
      dedupHash: row.dedupHash,
      dedupSequence: row.dedupSequence,
    }));
  });
}

export async function findGroupBatch(
  client: SqlClient,
  workspaceId: string,
  groupId: string,
): Promise<ImportBatch | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<RawBatch>(
      `SELECT ${BATCH_COLUMNS} FROM import_batches
        WHERE workspace_id = $1 AND group_id = $2 ORDER BY chunk_index, id LIMIT 1`,
      [workspaceId, groupId],
    );
    return row ? batchOf(row) : null;
  });
}

export async function listGroupBatches(
  client: SqlClient,
  workspaceId: string,
  groupId: string,
): Promise<ImportBatch[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<RawBatch>(
      `SELECT ${BATCH_COLUMNS} FROM import_batches
        WHERE workspace_id = $1 AND group_id = $2 ORDER BY chunk_index, id`,
      [workspaceId, groupId],
    );
    return rows.map(batchOf);
  });
}

export async function listPendingFiles(
  client: SqlClient,
  workspaceId: string,
  status: PendingStatus | "all" = "pending",
): Promise<PendingFile[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const columns = `id::text AS id, workspace_id::text AS "workspaceId", path,
      file_name AS "fileName", file_sha256 AS "fileSha256", size, mtime_ms AS "mtimeMs",
      detected_format AS "detectedFormat", reason_code AS "reasonCode", status,
      to_char(created_at, 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
      to_char(updated_at, 'YYYY-MM-DD HH24:MI:SS') AS "updatedAt"`;
    const rows =
      status === "all"
        ? await tx.all<Record<string, unknown>>(
            `SELECT ${columns} FROM import_pending WHERE workspace_id = $1 ORDER BY id DESC`,
            [workspaceId],
          )
        : await tx.all<Record<string, unknown>>(
            `SELECT ${columns} FROM import_pending WHERE workspace_id = $1 AND status = $2 ORDER BY id DESC`,
            [workspaceId, status],
          );
    return rows.map((row) => ({
      id: toNumber(row.id),
      workspaceId: toNumber(row.workspaceId),
      path: String(row.path),
      fileName: String(row.fileName),
      fileSha256: (row.fileSha256 as string | null) ?? null,
      size: toNumber(row.size),
      mtimeMs: toNumber(row.mtimeMs),
      detectedFormat: (row.detectedFormat as string | null) ?? null,
      reasonCode: (row.reasonCode as string | null) ?? null,
      status: row.status as PendingStatus,
      createdAt: String(row.createdAt),
      updatedAt: String(row.updatedAt),
    }));
  });
}

export async function getPendingFile(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<PendingFile | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<Record<string, unknown>>(
      `SELECT id::text AS id, workspace_id::text AS "workspaceId", path,
              file_name AS "fileName", file_sha256 AS "fileSha256", size, mtime_ms AS "mtimeMs",
              detected_format AS "detectedFormat", reason_code AS "reasonCode", status,
              to_char(created_at, 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
              to_char(updated_at, 'YYYY-MM-DD HH24:MI:SS') AS "updatedAt"
         FROM import_pending WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row) return null;
    return {
      id: toNumber(row.id),
      workspaceId: toNumber(row.workspaceId),
      path: String(row.path),
      fileName: String(row.fileName),
      fileSha256: (row.fileSha256 as string | null) ?? null,
      size: toNumber(row.size),
      mtimeMs: toNumber(row.mtimeMs),
      detectedFormat: (row.detectedFormat as string | null) ?? null,
      reasonCode: (row.reasonCode as string | null) ?? null,
      status: row.status as PendingStatus,
      createdAt: String(row.createdAt),
      updatedAt: String(row.updatedAt),
    };
  });
}

export async function upsertPendingFile(
  client: SqlClient,
  workspaceId: string,
  input: {
    path: string;
    fileName: string;
    fileSha256: string | null;
    size: number;
    mtimeMs: number;
    detectedFormat: string | null;
    reasonCode: string | null;
    status?: PendingStatus;
  },
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const existing = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM import_pending WHERE workspace_id = $1 AND path = $2",
      [workspaceId, input.path],
    );
    if (existing) {
      await tx.query(
        `UPDATE import_pending SET file_name = $3, file_sha256 = $4, size = $5, mtime_ms = $6,
           detected_format = $7, reason_code = $8, updated_at = now()
         WHERE workspace_id = $1 AND id = $2`,
        [
          workspaceId,
          existing.id,
          input.fileName,
          input.fileSha256,
          input.size,
          input.mtimeMs,
          input.detectedFormat,
          input.reasonCode,
        ],
      );
      await audit(tx, workspaceId, "import.pending.upsert", "import_pending", existing.id, null, {
        fileName: input.fileName,
        path: input.path,
      });
      return toNumber(existing.id);
    }
    const row = await tx.get<{ id: string }>(
      `INSERT INTO import_pending
         (workspace_id, path, file_name, file_sha256, size, mtime_ms, detected_format, reason_code, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id::text AS id`,
      [
        workspaceId,
        input.path,
        input.fileName,
        input.fileSha256,
        input.size,
        input.mtimeMs,
        input.detectedFormat,
        input.reasonCode,
        input.status ?? "pending",
      ],
    );
    const id = toNumber(row?.id ?? 0);
    await audit(tx, workspaceId, "import.pending.create", "import_pending", id, null, {
      fileName: input.fileName,
      path: input.path,
    });
    return id;
  });
}

export async function setPendingStatus(
  client: SqlClient,
  workspaceId: string,
  id: number,
  status: PendingStatus,
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ status: PendingStatus }>(
      "SELECT status FROM import_pending WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if (!before) return;
    await tx.query(
      "UPDATE import_pending SET status = $3, updated_at = now() WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id, status],
    );
    await audit(tx, workspaceId, "import.pending.status", "import_pending", id, before, { status });
  });
}

export async function getImportProfileRow(
  client: SqlClient,
  workspaceId: string,
  key: string,
): Promise<string | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ json: string }>(
      "SELECT profile_json::text AS json FROM import_profiles WHERE workspace_id = $1 AND profile_key = $2",
      [workspaceId, key],
    );
    return row?.json ?? null;
  });
}

export async function putImportProfileRow(
  client: SqlClient,
  workspaceId: string,
  key: string,
  json: string,
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO import_profiles (workspace_id, profile_key, profile_json)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (workspace_id, profile_key) DO UPDATE SET
         profile_json = EXCLUDED.profile_json, updated_at = now()`,
      [workspaceId, key, json],
    );
    await audit(tx, workspaceId, "import.profile.save", "import_profiles", key, null, { key });
  });
}

export async function listImportProfileRows(
  client: SqlClient,
  workspaceId: string,
): Promise<{ key: string; json: string }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ key: string; json: string }>(
      `SELECT profile_key AS key, profile_json::text AS json
         FROM import_profiles WHERE workspace_id = $1 ORDER BY updated_at DESC`,
      [workspaceId],
    );
    return rows;
  });
}

const ACCOUNT_COLUMNS = `id::text AS id, workspace_id::text AS "workspaceId", provider, kind,
  number, label, currency, is_manual AS "isManual", archived,
  ownership_share_pct::float8 AS "ownershipSharePct", origin,
  to_char(created_at, 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
  to_char(updated_at, 'YYYY-MM-DD HH24:MI:SS') AS "updatedAt"`;

const ACCOUNT_COLUMNS_A = `a.id::text AS id, a.workspace_id::text AS "workspaceId", a.provider,
  a.kind, a.number, a.label, a.currency, a.is_manual AS "isManual", a.archived,
  a.ownership_share_pct::float8 AS "ownershipSharePct", a.origin,
  to_char(a.created_at, 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
  to_char(a.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS "updatedAt"`;

interface RawAccount {
  id: string;
  workspaceId: string;
  provider: string;
  kind: "bank" | "card" | "other";
  number: string;
  label: string;
  currency: string;
  isManual: boolean;
  archived: boolean;
  ownershipSharePct: number;
  origin: string;
  createdAt: string;
  updatedAt: string;
}

const accountOf = (row: RawAccount): ImportAccount => ({
  ...row,
  id: toNumber(row.id),
  workspaceId: toNumber(row.workspaceId),
  ownershipSharePct: toNumber(row.ownershipSharePct),
});

export async function getImportAccount(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<ImportAccount | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<RawAccount>(
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    return row ? accountOf(row) : null;
  });
}

export async function getImportAccountBalance(
  client: SqlClient,
  workspaceId: string,
  accountId: number,
): Promise<ImportAccountBalanceRow | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{
      accountId: string;
      provider: string;
      accountNumber: string;
      balance: string;
      source: string;
      asOf: string | null;
      updatedAt: string;
    }>(
      `SELECT account_id::text AS "accountId", provider, account_number AS "accountNumber",
              balance::text AS balance, source, as_of::text AS "asOf",
              to_char(updated_at, 'YYYY-MM-DD HH24:MI:SS') AS "updatedAt"
         FROM account_balances WHERE workspace_id = $1 AND account_id = $2
         ORDER BY COALESCE(as_of, updated_at) DESC LIMIT 1`,
      [workspaceId, accountId],
    );
    if (!row) return null;
    return {
      accountId: toNumber(row.accountId),
      provider: row.provider,
      accountNumber: row.accountNumber,
      balance: toNumber(row.balance),
      source: row.source,
      asOf: row.asOf,
      updatedAt: row.updatedAt,
    };
  });
}

export async function listImportAccounts(
  client: SqlClient,
  workspaceId: string,
): Promise<(ImportAccount & { balance: ImportAccountBalanceRow | null })[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<RawAccount>(
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts
        WHERE workspace_id = $1 AND NOT archived ORDER BY kind, label`,
      [workspaceId],
    );
    const balances = await tx.all<{
      accountId: string;
      provider: string;
      accountNumber: string;
      balance: string;
      source: string;
      asOf: string | null;
      updatedAt: string;
    }>(
      `SELECT DISTINCT ON (account_id)
              account_id::text AS "accountId", provider, account_number AS "accountNumber",
              balance::text AS balance, source, as_of::text AS "asOf",
              to_char(updated_at, 'YYYY-MM-DD HH24:MI:SS') AS "updatedAt"
         FROM account_balances
        WHERE workspace_id = $1 AND account_id IS NOT NULL
        ORDER BY account_id, COALESCE(as_of, updated_at::date) DESC, updated_at DESC`,
      [workspaceId],
    );
    const byAccount = new Map<number, ImportAccountBalanceRow>();
    for (const row of balances) {
      byAccount.set(toNumber(row.accountId), {
        accountId: toNumber(row.accountId),
        provider: row.provider,
        accountNumber: row.accountNumber,
        balance: toNumber(row.balance),
        source: row.source,
        asOf: row.asOf,
        updatedAt: row.updatedAt,
      });
    }
    return rows.map((row) => {
      const account = accountOf(row);
      return { ...account, balance: byAccount.get(account.id) ?? null };
    });
  });
}

const CARD_PROVIDERS = new Set(["isracard", "cal", "max", "amex", "beyahadBishvilha", "behatsdaa"]);
const MANUAL_PROVIDERS = new Set(["cash", "manual"]);

function accountKindForProvider(provider: string): "bank" | "card" | "other" {
  if (CARD_PROVIDERS.has(provider)) return "card";
  if (MANUAL_PROVIDERS.has(provider) || provider === "file") return "other";
  return "bank";
}

function normalizeAccountAlias(value: string): string {
  return value
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\s"'`:*()]+/g, " ")
    .trim()
    .toLowerCase();
}

function slugifyAccount(value: string): string {
  const slug = normalizeAccountAlias(value)
    .replace(/[^a-z0-9\u05d0-\u05ea]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "account";
}

async function aliasesFor(
  tx: SqlClient,
  workspaceId: string,
  accountId: number,
  aliases: string[],
): Promise<void> {
  for (const alias of aliases) {
    const clean = alias.trim();
    const normalized = normalizeAccountAlias(clean);
    if (!clean || !normalized) continue;
    await tx.query(
      `INSERT INTO account_aliases (workspace_id, account_id, alias, normalized_alias)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (workspace_id, normalized_alias) DO NOTHING`,
      [workspaceId, accountId, clean, normalized],
    );
  }
}

async function accountsByNumber(
  tx: SqlClient,
  workspaceId: string,
  provider: string,
  number: string,
  currency?: string | null,
): Promise<ImportAccount[]> {
  const normalizedCurrency = currency?.trim().toUpperCase();
  const rows = normalizedCurrency
    ? await tx.all<RawAccount>(
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts
          WHERE workspace_id = $1 AND provider = $2 AND number = $3 AND currency = $4
          ORDER BY id`,
        [workspaceId, provider, number, normalizedCurrency],
      )
    : await tx.all<RawAccount>(
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts
          WHERE workspace_id = $1 AND provider = $2 AND number = $3 ORDER BY id`,
        [workspaceId, provider, number],
      );
  return rows.map(accountOf);
}

async function accountByAlias(
  tx: SqlClient,
  workspaceId: string,
  alias: string,
): Promise<ImportAccount | null> {
  const normalized = normalizeAccountAlias(alias);
  if (!normalized) return null;
  const row = await tx.get<RawAccount>(
    `SELECT ${ACCOUNT_COLUMNS_A}
       FROM accounts a
       JOIN account_aliases al ON al.account_id = a.id AND al.workspace_id = a.workspace_id
      WHERE a.workspace_id = $1 AND al.normalized_alias = $2`,
    [workspaceId, normalized],
  );
  return row ? accountOf(row) : null;
}

function similarity(a: string, b: string): number {
  const na = normalizeAccountAlias(a);
  const nb = normalizeAccountAlias(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  const ta = new Set(na.split(" "));
  const tb = new Set(nb.split(" "));
  let shared = 0;
  for (const token of ta) if (tb.has(token)) shared++;
  return shared / (ta.size + tb.size - shared);
}

export interface CreateImportAccountInput {
  provider?: string;
  kind?: "bank" | "card" | "other";
  number?: string;
  label: string;
  currency?: string;
  aliases?: string[];
  isManual?: boolean;
}

export async function createImportAccount(
  client: SqlClient,
  workspaceId: string,
  input: CreateImportAccountInput,
): Promise<{ account: ImportAccount; created: boolean }> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const provider = (input.provider ?? "file").trim() || "file";
    const kind = input.kind ?? accountKindForProvider(provider);
    const label = input.label.trim() || input.number || "חשבון";
    const number = (input.number ?? "").trim() || slugifyAccount(label);
    const currency = (input.currency ?? "ILS").trim().toUpperCase() || "ILS";
    const existing = (await accountsByNumber(tx, workspaceId, provider, number, currency))[0];
    if (existing) {
      await aliasesFor(tx, workspaceId, existing.id, [
        ...(input.aliases ?? []),
        label,
        number,
        `${label} (${number})`,
        `${provider} (${number})`,
      ]);
      return { account: existing, created: false };
    }
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency, is_manual)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (workspace_id, provider, number, currency) DO NOTHING
       RETURNING id::text AS id`,
      [workspaceId, provider, kind, number, label, currency, input.isManual === true],
    );
    let account = inserted
      ? await tx.get<RawAccount>(
          `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = $1 AND id = $2`,
          [workspaceId, inserted.id],
        )
      : await tx.get<RawAccount>(
          `SELECT ${ACCOUNT_COLUMNS} FROM accounts
            WHERE workspace_id = $1 AND number = $2 AND currency = $3 ORDER BY id LIMIT 1`,
          [workspaceId, number, currency],
        );
    if (!account) {
      account = await tx.get<RawAccount>(
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = $1 AND provider = $2 AND number = $3 AND currency = $4`,
        [workspaceId, provider, number, currency],
      );
    }
    if (!account) throw new Error("failed to create account");
    const created = inserted != null;
    await aliasesFor(tx, workspaceId, toNumber(account.id), [
      ...(input.aliases ?? []),
      label,
      number,
      `${label} (${number})`,
      `${provider} (${number})`,
    ]);
    if (created) {
      await audit(tx, workspaceId, "import.account.create", "accounts", account.id, null, {
        provider,
        kind,
        number,
        label,
        currency,
        isManual: input.isManual === true,
      });
    }
    return { account: accountOf(account), created };
  });
}

export interface ResolveImportAccountInput {
  id?: number | null;
  provider?: string | null;
  kind?: "bank" | "card" | "other" | null;
  number?: string | null;
  label?: string | null;
  currency?: string | null;
  create?: boolean;
}

export async function resolveImportAccount(
  client: SqlClient,
  workspaceId: string,
  input: ResolveImportAccountInput,
): Promise<ResolvedImportAccount | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    if (input.id != null) {
      const account = await tx.get<RawAccount>(
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, input.id],
      );
      return account
        ? {
            account: accountOf(account),
            created: false,
            ambiguous: false,
            candidates: [accountOf(account)],
          }
        : null;
    }
    const provider = (input.provider ?? "").trim();
    const number = (input.number ?? "").trim();
    const currency = (input.currency ?? "").trim().toUpperCase();
    const kind = input.kind ?? null;
    const crossProviderLookup =
      !provider || provider === "file" || provider === "cash" || provider === "manual";
    if (provider && number) {
      const exact = await accountsByNumber(tx, workspaceId, provider, number, currency);
      if (exact.length > 0)
        return {
          account: exact[0],
          created: false,
          ambiguous: exact.length > 1,
          candidates: exact,
        };
    }
    if (number && crossProviderLookup) {
      const rows = currency
        ? await tx.all<RawAccount>(
            `SELECT ${ACCOUNT_COLUMNS} FROM accounts
              WHERE workspace_id = $1 AND number = $2 AND currency = $3
              ORDER BY CASE WHEN provider = $4 THEN 0 WHEN kind <> 'other' THEN 1 ELSE 2 END, id`,
            [workspaceId, number, currency, provider],
          )
        : await tx.all<RawAccount>(
            `SELECT ${ACCOUNT_COLUMNS} FROM accounts
              WHERE workspace_id = $1 AND number = $2
              ORDER BY CASE WHEN provider = $3 THEN 0 WHEN kind <> 'other' THEN 1 ELSE 2 END, id`,
            [workspaceId, number, provider],
          );
      const matches = rows.map(accountOf);
      const hinted = matches.filter(
        (account) =>
          (!kind || account.kind === kind) && (!provider || account.provider === provider),
      );
      if (hinted.length === 1)
        return { account: hinted[0], created: false, ambiguous: false, candidates: hinted };
      if (matches.length === 1)
        return { account: matches[0], created: false, ambiguous: false, candidates: matches };
      if (matches.length > 1)
        return {
          account: hinted[0] ?? matches[0],
          created: false,
          ambiguous: true,
          candidates: hinted.length > 0 ? hinted : matches,
        };
      const byAlias = await accountByAlias(tx, workspaceId, number);
      if (byAlias && (!currency || byAlias.currency === currency))
        return { account: byAlias, created: false, ambiguous: false, candidates: [byAlias] };
    }
    const label = (input.label ?? "").trim();
    if (label) {
      const normalizedAlias = normalizeAccountAlias(label);
      const params: SqlValue[] = [workspaceId, label, normalizedAlias];
      const conditions = ["a.workspace_id = $1", "(a.label = $2 OR al.normalized_alias = $3)"];
      if (!crossProviderLookup && provider) {
        params.push(provider);
        conditions.push(`a.provider = $${params.length}`);
      }
      if (currency) {
        params.push(currency);
        conditions.push(`a.currency = $${params.length}`);
      }
      if (kind) {
        params.push(kind);
        conditions.push(`a.kind = $${params.length}`);
      }
      const rows = await tx.all<RawAccount>(
        `SELECT ${ACCOUNT_COLUMNS_A} FROM accounts a
         LEFT JOIN account_aliases al ON al.account_id = a.id AND al.workspace_id = a.workspace_id
         WHERE ${conditions.join(" AND ")} ORDER BY a.id`,
        params,
      );
      const seen = new Map<number, ImportAccount>();
      for (const row of rows) {
        const account = accountOf(row);
        seen.set(account.id, account);
      }
      const candidates = [...seen.values()];
      if (candidates.length === 1)
        return { account: candidates[0], created: false, ambiguous: false, candidates };
      if (candidates.length > 1)
        return { account: candidates[0], created: false, ambiguous: true, candidates };
    }
    const reference = crossProviderLookup ? label || number : "";
    if (reference) {
      const all = await tx.all<RawAccount>(
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = $1 AND NOT archived ORDER BY kind, label`,
        [workspaceId],
      );
      const candidates = all
        .map(accountOf)
        .map((account) => ({
          account,
          score: Math.max(
            similarity(reference, account.label),
            similarity(reference, account.number),
          ),
        }))
        .filter(
          (candidate) =>
            candidate.score >= 0.85 &&
            (!currency || candidate.account.currency === currency) &&
            (!kind || candidate.account.kind === kind) &&
            (!provider || candidate.account.provider === provider),
        )
        .sort((a, b) => b.score - a.score)
        .map((candidate) => candidate.account);
      if (candidates.length > 0)
        return { account: candidates[0], created: false, ambiguous: true, candidates };
    }
    if (input.create === false) return null;
    const result = await createImportAccount(tx, workspaceId, {
      provider: provider || "file",
      kind: input.kind ?? accountKindForProvider(provider || "file"),
      number: number || undefined,
      label: label || number || "חשבון חדש",
      currency: input.currency ?? "ILS",
    });
    return { account: result.account, created: result.created, ambiguous: false, candidates: [] };
  });
}

export async function mergeImportAccounts(
  client: SqlClient,
  workspaceId: string,
  sourceId: number,
  targetId: number,
): Promise<MergeImportAccountsResult> {
  return inWorkspace(client, workspaceId, async (tx) => {
    if (sourceId === targetId) return { ok: false, reason: "same-account" };
    const sourceRow = await tx.get<RawAccount>(
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, sourceId],
    );
    const targetRow = await tx.get<RawAccount>(
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, targetId],
    );
    if (!sourceRow || !targetRow) return { ok: false, reason: "not-found" };
    const source = accountOf(sourceRow);
    const target = accountOf(targetRow);
    if (source.currency !== target.currency) return { ok: false, reason: "kind-mismatch" };
    const movedResult = await tx.query(
      `UPDATE transactions SET account_id = $3, updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND account_id = $2`,
      [workspaceId, sourceId, targetId],
    );
    await tx.query(
      `DELETE FROM account_aliases s
        WHERE s.workspace_id = $1 AND s.account_id = $2
          AND EXISTS (
            SELECT 1 FROM account_aliases t
             WHERE t.workspace_id = s.workspace_id AND t.account_id = $3
               AND t.normalized_alias = s.normalized_alias
          )`,
      [workspaceId, sourceId, targetId],
    );
    await tx.query(
      "UPDATE account_aliases SET account_id = $3 WHERE workspace_id = $1 AND account_id = $2",
      [workspaceId, sourceId, targetId],
    );
    await tx.query(
      `DELETE FROM account_balances
        WHERE workspace_id = $1 AND account_id = $2
          AND EXISTS (
            SELECT 1 FROM account_balances target
             WHERE target.workspace_id = $1 AND target.account_id = $3
          )`,
      [workspaceId, sourceId, targetId],
    );
    await tx.query(
      "UPDATE account_balances SET account_id = $3 WHERE workspace_id = $1 AND account_id = $2",
      [workspaceId, sourceId, targetId],
    );
    await tx.query("DELETE FROM account_aliases WHERE workspace_id = $1 AND account_id = $2", [
      workspaceId,
      sourceId,
    ]);
    await tx.query("DELETE FROM accounts WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      sourceId,
    ]);
    await aliasesFor(tx, workspaceId, targetId, [
      source.label,
      source.number,
      `${source.provider} (${source.number})`,
    ]);
    await audit(
      tx,
      workspaceId,
      "import.account.merge",
      "accounts",
      targetId,
      { sourceId },
      {
        targetId,
        moved: movedResult.rowCount ?? 0,
      },
    );
    return { ok: true, moved: movedResult.rowCount ?? 0 };
  });
}

export async function listImportHouseholdMembers(
  client: SqlClient,
  workspaceId: string,
): Promise<{ id: string; name: string }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = 'household'",
      [workspaceId],
    );
    if (!row?.value) return [];
    try {
      return parseHousehold(JSON.parse(row.value)).members.map((member) => ({
        id: member.id,
        name: member.name,
      }));
    } catch {
      return [];
    }
  });
}

export async function getImportGlobalSetting(
  client: SqlClient,
  workspaceId: string,
  key: string,
): Promise<string | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]);
    return row?.value ?? null;
  });
}

export async function setImportGlobalSetting(
  client: SqlClient,
  workspaceId: string,
  key: string,
  value: string,
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [key, value],
    );
  });
}

export async function listImportCategories(
  client: SqlClient,
  workspaceId: string,
  opts: { kind?: "expense" | "income"; leavesOnly?: boolean } = {},
): Promise<ImportCategory[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const where = ["workspace_id = $1"];
    const params: SqlValue[] = [workspaceId];
    if (opts.kind) {
      params.push(opts.kind);
      where.push(`kind = $${params.length}`);
    }
    if (opts.leavesOnly)
      where.push("id NOT IN (SELECT parent_id FROM categories WHERE parent_id IS NOT NULL)");
    const rows = await tx.all<{
      id: string;
      parentId: string | null;
      name: string;
      key: string | null;
      color: string;
      icon: string | null;
      kind: "expense" | "income";
      budgetMode: string;
      description: string | null;
      needType: string | null;
      costType: string | null;
      vatDeductible: boolean;
    }>(
      `SELECT id::text AS id, parent_id::text AS "parentId", name, key, color, icon, kind,
              budget_mode AS "budgetMode", description, need_type AS "needType",
              cost_type AS "costType", vat_deductible AS "vatDeductible"
         FROM categories WHERE ${where.join(" AND ")} ORDER BY name`,
      params,
    );
    return rows.map((row) => ({
      ...row,
      id: toNumber(row.id),
      parentId: row.parentId == null ? null : toNumber(row.parentId),
      vatDeductible: row.vatDeductible === true,
    }));
  });
}

export async function categoryIdsByName(
  client: SqlClient,
  workspaceId: string,
  names: string[],
): Promise<Map<string, { id: number; kind: "expense" | "income" }>> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const out = new Map<string, { id: number; kind: "expense" | "income" }>();
    const unique = [...new Set(names.filter(Boolean))];
    if (unique.length === 0) return out;
    const rows = await tx.all<{ id: string; name: string; kind: "expense" | "income" }>(
      `SELECT id::text AS id, name, kind FROM categories
        WHERE workspace_id = $1 AND name = ANY($2::text[])
          AND id NOT IN (SELECT parent_id FROM categories WHERE parent_id IS NOT NULL)
        ORDER BY id`,
      [workspaceId, unique],
    );
    for (const row of rows) {
      if (!out.has(row.name)) out.set(row.name, { id: toNumber(row.id), kind: row.kind });
    }
    return out;
  });
}

export async function listImportRules(
  client: SqlClient,
  workspaceId: string,
): Promise<ImportRuleRow[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      field: ImportRuleRow["field"];
      op: ImportRuleRow["op"];
      value: string;
      categoryId: string | null;
      kind: ImportRuleRow["kind"] | null;
    }>(
      `SELECT id::text AS id, field, op, value, category_id::text AS "categoryId", kind
         FROM rules WHERE workspace_id = $1 ORDER BY id`,
      [workspaceId],
    );
    return rows
      .map((row) => ({
        id: toNumber(row.id),
        field: row.field,
        op: row.op,
        value: row.value,
        ...(row.categoryId == null ? {} : { categoryId: toNumber(row.categoryId) }),
        ...(row.kind == null ? {} : { kind: row.kind }),
      }))
      .filter((rule) => {
        if (
          (rule.field === "merchant" || rule.field === "account") &&
          (rule.op === "contains" || rule.op === "equals")
        ) {
          return normalizeMerchantV1(rule.value) !== "";
        }
        return true;
      });
  });
}

export async function listImportGenericPatterns(
  client: SqlClient,
  workspaceId: string,
): Promise<string[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ pattern: string }>(
      "SELECT pattern FROM generic_descriptions WHERE workspace_id = $1 ORDER BY pattern",
      [workspaceId],
    );
    return rows.map((row) => row.pattern);
  });
}

export async function lookupMerchantCategoriesBulk(
  client: SqlClient,
  workspaceId: string,
  descriptions: string[],
): Promise<Map<string, ImportMerchantMapping>> {
  return inWorkspace(client, workspaceId, async (tx) => {
    if (descriptions.length === 0) return new Map();
    const keys = new Set<string>();
    const candidates = new Map<string, { v2: string; v1: string }>();
    for (const description of descriptions) {
      const v2 = normalizeMerchantV2(description);
      const v1 = normalizeMerchantV1(description);
      const key = v2 || v1;
      if (!key) continue;
      keys.add(key);
      keys.add(v1);
      candidates.set(description, { v2: key, v1 });
    }
    if (keys.size === 0) return new Map();
    const rows = await tx.all<{
      merchantKey: string;
      categoryId: string;
      kind: "expense" | "income";
      source: "user" | "approved-ai";
    }>(
      `SELECT merchant_key AS "merchantKey", category_id::text AS "categoryId", kind, source
         FROM merchant_categories
        WHERE workspace_id = $1 AND merchant_key = ANY($2::text[])`,
      [workspaceId, [...keys]],
    );
    const byKey = new Map<string, ImportMerchantMapping>();
    for (const row of rows) {
      byKey.set(row.merchantKey, {
        merchantKey: row.merchantKey,
        categoryId: toNumber(row.categoryId),
        kind: row.kind,
        source: row.source,
      });
    }
    const result = new Map<string, ImportMerchantMapping>();
    for (const [description, { v2, v1 }] of candidates) {
      const mapping = byKey.get(v2) ?? byKey.get(v1);
      if (mapping) result.set(description, mapping);
    }
    return result;
  });
}

export async function recordMerchantCategory(
  client: SqlClient,
  workspaceId: string,
  description: string,
  categoryId: number,
  kind: "expense" | "income",
  source: "user" | "approved-ai",
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    const key = normalizeMerchant(description);
    if (!key) return;
    await tx.query(
      `INSERT INTO merchant_categories
         (workspace_id, merchant_key, category_id, kind, source, hit_count)
       VALUES ($1, $2, $3, $4, $5, 0)
       ON CONFLICT (workspace_id, merchant_key) DO UPDATE SET
         category_id = EXCLUDED.category_id,
         kind = EXCLUDED.kind,
         source = CASE
           WHEN merchant_categories.source = 'user' AND EXCLUDED.source = 'approved-ai'
             THEN 'user'
           ELSE EXCLUDED.source
         END,
         updated_at = now()`,
      [workspaceId, key, categoryId, kind, source],
    );
  });
}

export async function incrementMerchantHits(
  client: SqlClient,
  workspaceId: string,
  merchantKeys: string[],
): Promise<void> {
  if (merchantKeys.length === 0) return;
  await inWorkspace(client, workspaceId, async (tx) => {
    for (const key of merchantKeys) {
      await tx.query(
        `UPDATE merchant_categories SET hit_count = hit_count + 1, updated_at = now()
          WHERE workspace_id = $1 AND merchant_key = $2`,
        [workspaceId, key],
      );
    }
  });
}

export async function learnMerchantMemoryForBatch(
  client: SqlClient,
  workspaceId: string,
  batchId: number,
  options: { incrementHits?: boolean } = {},
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      description: string;
      categoryId: string;
      kind: "expense" | "income";
      categoryOrigin: string;
    }>(
      `SELECT description, category_id::text AS "categoryId", kind,
              category_origin AS "categoryOrigin"
         FROM transactions
        WHERE workspace_id = $1 AND import_batch_id = $2 AND category_id IS NOT NULL
          AND kind IN ('expense','income')
          AND category_origin IN ('user','rule','memory','file','dictionary','pattern')`,
      [workspaceId, batchId],
    );
    const memoryKeys: string[] = [];
    for (const row of rows) {
      await recordMerchantCategory(
        tx,
        workspaceId,
        row.description,
        toNumber(row.categoryId),
        row.kind,
        "user",
      );
      if (row.categoryOrigin === "memory") {
        const key = normalizeMerchant(row.description);
        if (key) memoryKeys.push(key);
      }
    }
    if (options.incrementHits !== false) {
      await incrementMerchantHits(tx, workspaceId, memoryKeys);
    }
    return rows.length;
  });
}

export async function forgetImportMerchant(
  client: SqlClient,
  workspaceId: string,
  merchant: string,
  transactionIds: readonly number[] = [],
): Promise<{ forgotten: number; cleared: number }> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const forgottenResult = await tx.query(
      "DELETE FROM merchant_categories WHERE workspace_id = $1 AND merchant_key = $2",
      [workspaceId, merchant],
    );
    const forgotten = forgottenResult.rowCount ?? 0;
    const ids = transactionIds.filter((id) => Number.isInteger(id) && id > 0);
    let cleared = 0;
    if (ids.length > 0) {
      const clearedResult = await tx.query(
        `UPDATE transactions SET category_id = NULL, category_source = NULL,
           category_origin = 'none', needs_review = true, updated_at = now(), version = version + 1
         WHERE workspace_id = $1 AND id = ANY($2::bigint[])
           AND category_origin IN ('memory','dictionary','pattern','rule','ai','none')
           AND (category_source IS DISTINCT FROM 'user' OR category_origin = 'rule')`,
        [workspaceId, ids],
      );
      cleared = clearedResult.rowCount ?? 0;
      await tx.query(
        `UPDATE transactions SET category_source = 'user', category_origin = 'user',
           updated_at = now(), version = version + 1
         WHERE workspace_id = $1 AND id = ANY($2::bigint[]) AND category_id IS NOT NULL`,
        [workspaceId, ids],
      );
    }
    await audit(tx, workspaceId, "import.merchant.forget", "merchant_categories", merchant, null, {
      merchant,
      forgotten,
      cleared,
    });
    return { forgotten, cleared };
  });
}

export async function insertImportTransaction(
  client: SqlClient,
  workspaceId: string,
  input: ImportTransactionInsert,
): Promise<number | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO transactions (
         workspace_id, account_number, account_id, date, processed_date, original_amount, original_currency,
         charged_amount, charged_currency, description, memo, type, status, identifier, installment_number,
         installment_total, category_id, category_source, provider, sync_run_id, dedup_hash, dedup_hash_legacy,
         dedup_sequence, kind, needs_review, business_share_pct, owner, origin, import_batch_id, import_row_index,
         kind_source, memo_source, category_origin, merchant_key
       ) VALUES (
         $1, $2, $3, $4::date, $5::date, $6, $7, $8, $9, $10, $11, $12, 'completed', $13, $14, $15,
         $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33
       )
       ON CONFLICT (workspace_id, dedup_hash, dedup_sequence) DO NOTHING
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.accountNumber,
        input.accountId,
        input.date,
        input.processedDate,
        input.originalAmount,
        input.originalCurrency,
        input.chargedAmount,
        input.chargedCurrency,
        input.description,
        input.memo,
        input.type,
        input.identifier,
        input.installmentNumber,
        input.installmentTotal,
        input.categoryId,
        input.categorySource,
        input.provider,
        input.syncRunId,
        input.dedupHash,
        input.dedupHashLegacy,
        input.dedupSequence,
        input.kind,
        input.needsReview,
        input.businessSharePct,
        input.owner,
        input.origin,
        input.importBatchId,
        input.importRowIndex,
        input.kindSource,
        input.memoSource,
        input.categoryOrigin,
        input.merchantKey,
      ],
    );
    if (!row) return null;
    const id = toNumber(row.id);
    for (const tag of input.tags) {
      await tx.query(
        `INSERT INTO transaction_tags (workspace_id, transaction_id, tag)
         VALUES ($1, $2, $3) ON CONFLICT (transaction_id, tag) DO NOTHING`,
        [workspaceId, id, tag],
      );
    }
    return id;
  });
}

const BALANCE_PRIORITY: Record<string, number> = {
  calculated: 0,
  sync: 1,
  file: 2,
  manual: 3,
};

function shouldApplyBalance(
  stored: { asOf: string | null; source: string | null } | null,
  incoming: { asOf: string; source: string },
): boolean {
  if (!stored || !stored.asOf) return true;
  if (incoming.asOf > stored.asOf) return true;
  if (incoming.asOf < stored.asOf) return false;
  return (BALANCE_PRIORITY[incoming.source] ?? 0) >= (BALANCE_PRIORITY[stored.source ?? ""] ?? 0);
}

export async function upsertImportAccountBalance(
  client: SqlClient,
  workspaceId: string,
  input: {
    accountId: number | null;
    provider: string;
    accountNumber: string;
    balance: number;
    source: "sync" | "file" | "manual" | "calculated";
    asOf: string;
    drift?: number | null;
  },
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const existing =
      input.accountId != null
        ? await tx.get<{
            id: string;
            asOf: string | null;
            source: string | null;
            drift: string | null;
          }>(
            `SELECT id::text AS id, as_of::text AS "asOf", source, drift::text AS drift
               FROM account_balances WHERE workspace_id = $1 AND account_id = $2`,
            [workspaceId, input.accountId],
          )
        : await tx.get<{
            id: string;
            asOf: string | null;
            source: string | null;
            drift: string | null;
          }>(
            `SELECT id::text AS id, as_of::text AS "asOf", source, drift::text AS drift
               FROM account_balances
              WHERE workspace_id = $1 AND provider = $2 AND account_number = $3 AND account_id IS NULL`,
            [workspaceId, input.provider, input.accountNumber],
          );
    if (!shouldApplyBalance(existing ?? null, { asOf: input.asOf, source: input.source })) {
      return false;
    }
    if (existing) {
      await tx.query(
        `UPDATE account_balances
            SET provider = $2, account_number = $3, account_id = $4, balance = $5,
                drift = $6, source = $7, as_of = $8::date, updated_at = now()
          WHERE workspace_id = $1 AND id = $9`,
        [
          workspaceId,
          input.provider,
          input.accountNumber,
          input.accountId,
          input.balance,
          input.drift === undefined
            ? existing.drift == null
              ? null
              : toNumber(existing.drift)
            : input.drift,
          input.source,
          input.asOf,
          existing.id,
        ],
      );
      return true;
    }
    await tx.query(
      `INSERT INTO account_balances
         (workspace_id, provider, account_number, account_id, balance, drift, source, as_of, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, now())`,
      [
        workspaceId,
        input.provider,
        input.accountNumber,
        input.accountId,
        input.balance,
        input.drift ?? null,
        input.source,
        input.asOf,
      ],
    );
    return true;
  });
}

function dataDirPath(): string {
  const dir = process.env.PENNY_DATA_DIR;
  if (dir) return path.resolve(dir);
  if (process.env.VERCEL) return "/tmp/penny-demo";
  return path.join(process.cwd(), "data");
}

export function receiptPathFor(workspaceId: number | string, receipt: Receipt): string | null {
  const folder = path.resolve(
    dataDirPath(),
    "receipts",
    String(workspaceId),
    String(receipt.transactionId),
  );
  const file = path.resolve(folder, receipt.fileName);
  if (!file.startsWith(folder + path.sep)) return null;
  return file;
}

async function queueFileCleanupIn(tx: SqlClient, filePath: string): Promise<void> {
  await tx.query(
    "INSERT INTO pending_file_cleanup (path) VALUES ($1) ON CONFLICT (path) DO NOTHING",
    [filePath],
  );
}

async function cleanDependenciesIn(
  tx: SqlClient,
  workspaceId: string,
  ids: number[],
): Promise<void> {
  if (ids.length === 0) return;
  const receipts = await tx.all<{
    id: string;
    transactionId: string;
    fileName: string;
    originalName: string;
    mime: string;
    size: number;
    uploadedAt: string;
  }>(
    `SELECT id::text AS id, transaction_id::text AS "transactionId", file_name AS "fileName",
            original_name AS "originalName", mime, size,
            to_char(uploaded_at, 'YYYY-MM-DD HH24:MI:SS') AS "uploadedAt"
       FROM transaction_receipts
      WHERE workspace_id = $1 AND transaction_id = ANY($2::bigint[])`,
    [workspaceId, ids],
  );
  for (const row of receipts) {
    const receipt: Receipt = {
      id: toNumber(row.id),
      transactionId: toNumber(row.transactionId),
      fileName: row.fileName,
      originalName: row.originalName,
      mime: row.mime,
      size: row.size,
      uploadedAt: row.uploadedAt,
    };
    await tx.query("DELETE FROM transaction_receipts WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      receipt.id,
    ]);
    const file = receiptPathFor(workspaceId, receipt);
    if (file) await queueFileCleanupIn(tx, file);
  }
  await tx.query(
    "DELETE FROM expense_shares WHERE workspace_id = $1 AND transaction_id = ANY($2::bigint[])",
    [workspaceId, ids],
  );
  await tx.query(
    `DELETE FROM flow_matches
      WHERE workspace_id = $1 AND (primary_txn_id = ANY($2::bigint[]) OR other_txn_id = ANY($2::bigint[]))`,
    [workspaceId, ids],
  );
  await tx.query("DELETE FROM sheet_import_rows WHERE transaction_id = ANY($1::bigint[])", [ids]);
}

async function forgetBatchMerchantMemoryIn(
  tx: SqlClient,
  workspaceId: string,
  batchIds: number[],
): Promise<number> {
  if (batchIds.length === 0) return 0;
  const keys = await tx.all<{ key: string }>(
    `SELECT DISTINCT merchant_key AS key FROM transactions
      WHERE workspace_id = $1 AND import_batch_id = ANY($2::bigint[]) AND merchant_key IS NOT NULL`,
    [workspaceId, batchIds],
  );
  if (keys.length === 0) return 0;
  let removed = 0;
  for (const { key } of keys) {
    const used = await tx.get<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM transactions
        WHERE workspace_id = $1 AND merchant_key = $2 AND deleted_at IS NULL
          AND (import_batch_id IS NULL OR NOT (import_batch_id = ANY($3::bigint[])))`,
      [workspaceId, key, batchIds],
    );
    if (toNumber(used?.n ?? 0) > 0) continue;
    const result = await tx.query(
      "DELETE FROM merchant_categories WHERE workspace_id = $1 AND merchant_key = $2",
      [workspaceId, key],
    );
    removed += result.rowCount ?? 0;
  }
  return removed;
}

interface BatchBalanceMeta {
  hadPrevious?: boolean;
  asOf?: string | null;
  source?: string | null;
  wroteAsOf?: string | null;
  wroteSource?: string;
}

async function restoreBatchBalanceIn(
  tx: SqlClient,
  workspaceId: string,
  batch: ImportBatch,
): Promise<boolean> {
  if (batch.balanceAsOf == null || batch.accountId == null) return true;
  let meta: BatchBalanceMeta | null = null;
  try {
    meta = JSON.parse(batch.balanceAsOf) as BatchBalanceMeta;
  } catch {
    meta = { hadPrevious: true, asOf: batch.balanceAsOf, source: "file" };
  }
  if (!meta) meta = { hadPrevious: true, asOf: batch.balanceAsOf, source: "file" };
  const current = await tx.get<{
    balance: string;
    asOf: string | null;
    source: string;
  }>(
    `SELECT balance::text AS balance, as_of::text AS "asOf", source
       FROM account_balances WHERE workspace_id = $1 AND account_id = $2
       ORDER BY COALESCE(as_of, updated_at::date) DESC, updated_at DESC LIMIT 1`,
    [workspaceId, batch.accountId],
  );
  const accountRow = await tx.get<{ provider: string; number: string }>(
    "SELECT provider, number FROM accounts WHERE workspace_id = $1 AND id = $2",
    [workspaceId, batch.accountId],
  );
  const insertPrevious = async (balance: number, asOf: string | null, source: string) => {
    if (!accountRow) return;
    await tx.query(
      `INSERT INTO account_balances
         (workspace_id, provider, account_number, balance, account_id, source, as_of, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date, now())`,
      [workspaceId, accountRow.provider, accountRow.number, balance, batch.accountId, source, asOf],
    );
  };
  if (!current) {
    if (meta.hadPrevious !== false && batch.balanceValue != null) {
      await insertPrevious(batch.balanceValue, meta.asOf ?? null, meta.source ?? "file");
    }
    return true;
  }
  const expectedAsOf = meta.wroteAsOf;
  const expectedSource = meta.wroteSource ?? "file";
  const stillOwnsBalance =
    expectedAsOf !== undefined
      ? current.asOf === expectedAsOf && current.source === expectedSource
      : current.source === expectedSource;
  if (!stillOwnsBalance) return false;
  if (meta.hadPrevious !== false && batch.balanceValue != null) {
    const updated = await tx.query(
      `UPDATE account_balances SET balance = $3, source = $4, as_of = $5::date, updated_at = now()
        WHERE workspace_id = $1 AND account_id = $2`,
      [workspaceId, batch.accountId, batch.balanceValue, meta.source ?? "file", meta.asOf ?? null],
    );
    if ((updated.rowCount ?? 0) === 0) {
      await insertPrevious(batch.balanceValue, meta.asOf ?? null, meta.source ?? "file");
    }
    return true;
  }
  await tx.query(
    "DELETE FROM account_balances WHERE workspace_id = $1 AND account_id = $2 AND source = 'file'",
    [workspaceId, batch.accountId],
  );
  return true;
}

export interface DeleteBatchResult {
  removed: number;
  keptAdopted: number;
  batches: number[];
  groupId: string | null;
  balanceWarning: string | null;
}

export async function deleteImportBatch(
  client: SqlClient,
  workspaceId: string,
  batchId: number,
  options: { group?: boolean } = {},
): Promise<DeleteBatchResult> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const batch = await getImportBatchIn(tx, workspaceId, batchId);
    if (!batch) {
      return {
        removed: 0,
        keptAdopted: 0,
        batches: [],
        groupId: null,
        balanceWarning: null,
      };
    }
    const batches =
      options.group && batch.groupId
        ? (
            await tx.all<{ id: string }>(
              "SELECT id::text AS id FROM import_batches WHERE workspace_id = $1 AND group_id = $2",
              [workspaceId, batch.groupId],
            )
          ).map((row) => toNumber(row.id))
        : [batchId];
    const adoptedRow = await tx.get<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM transactions
        WHERE workspace_id = $1 AND import_batch_id = ANY($2::bigint[])
          AND (origin NOT IN ('file','manual') OR adopted_at IS NOT NULL)`,
      [workspaceId, batches],
    );
    const keptAdopted = toNumber(adoptedRow?.n ?? 0);
    await tx.query(
      `UPDATE transactions SET import_batch_id = NULL, import_row_index = NULL,
         updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND import_batch_id = ANY($2::bigint[])
          AND (origin NOT IN ('file','manual') OR adopted_at IS NOT NULL)`,
      [workspaceId, batches],
    );
    const deletable = await tx.all<{ id: string }>(
      `SELECT id::text AS id FROM transactions
        WHERE workspace_id = $1 AND import_batch_id = ANY($2::bigint[])
          AND origin IN ('file','manual') AND adopted_at IS NULL`,
      [workspaceId, batches],
    );
    const ids = deletable.map((row) => toNumber(row.id));
    await forgetBatchMerchantMemoryIn(tx, workspaceId, batches);
    await cleanDependenciesIn(tx, workspaceId, ids);
    if (ids.length > 0) {
      await tx.query(
        "DELETE FROM transactions WHERE workspace_id = $1 AND id = ANY($2::bigint[])",
        [workspaceId, ids],
      );
    }
    const batchRows = (
      await Promise.all(batches.map((id) => getImportBatchIn(tx, workspaceId, id)))
    )
      .filter((row): row is ImportBatch => row != null)
      .sort((a, b) => b.id - a.id);
    let keptNewerBalance = false;
    for (const row of batchRows) {
      if (row.status !== "undone" && !(await restoreBatchBalanceIn(tx, workspaceId, row))) {
        keptNewerBalance = true;
      }
    }
    await tx.query(
      `UPDATE import_batches SET status = 'undone', updated_at = now()
        WHERE workspace_id = $1 AND id = ANY($2::bigint[])`,
      [workspaceId, batches],
    );
    const result: DeleteBatchResult = {
      removed: ids.length,
      keptAdopted,
      batches,
      groupId: batch.groupId ?? null,
      balanceWarning: keptNewerBalance
        ? "A newer synced balance was kept; the imported rows were still undone."
        : null,
    };
    await audit(
      tx,
      workspaceId,
      "import.batch.undo",
      "import_batches",
      batchId,
      {
        status: batch.status,
      },
      result,
    );
    return result;
  });
}

export async function deleteImportedTransaction(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<"deleted" | "hidden" | "missing"> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ origin: string; adopted_at: string | null }>(
      "SELECT origin, adopted_at FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if (!row) return "missing";
    if (row.origin !== "file" && row.origin !== "manual") {
      await tx.query(
        "UPDATE transactions SET is_excluded = true, updated_at = now(), version = version + 1 WHERE workspace_id = $1 AND id = $2",
        [workspaceId, id],
      );
      return "hidden";
    }
    if (row.adopted_at) return "hidden";
    await cleanDependenciesIn(tx, workspaceId, [id]);
    await tx.query("DELETE FROM transactions WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
    await audit(tx, workspaceId, "import.transaction.delete", "transactions", id, null, {
      id,
    });
    return "deleted";
  });
}

export async function listPendingFileCleanup(
  client: SqlClient,
  workspaceId: string,
  limit = 200,
): Promise<{ id: number; path: string }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ id: string; path: string }>(
      "SELECT id::text AS id, path FROM pending_file_cleanup ORDER BY attempts, id LIMIT $1",
      [limit],
    );
    return rows.map((row) => ({ id: toNumber(row.id), path: row.path }));
  });
}

export async function deletePendingFileCleanup(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    await tx.query("DELETE FROM pending_file_cleanup WHERE id = $1", [id]);
  });
}

export async function failPendingFileCleanup(
  client: SqlClient,
  workspaceId: string,
  id: number,
  error: string,
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      "UPDATE pending_file_cleanup SET attempts = attempts + 1, last_error = now() WHERE id = $1",
      [id],
    );
    void error;
  });
}

const RECEIPT_COLUMNS = `id::text AS id, transaction_id::text AS "transactionId",
  file_name AS "fileName", original_name AS "originalName", mime, size,
  to_char(uploaded_at, 'YYYY-MM-DD HH24:MI:SS') AS "uploadedAt"`;

interface RawReceipt {
  id: string;
  transactionId: string;
  fileName: string;
  originalName: string;
  mime: string;
  size: number;
  uploadedAt: string;
}

const receiptOf = (row: RawReceipt): Receipt => ({
  ...row,
  id: toNumber(row.id),
  transactionId: toNumber(row.transactionId),
});

function safeReceiptFileName(name: string): string {
  return (
    name
      .replace(/\.[^.]+$/, "")
      .replace(/[^\p{L}\p{N}._-]+/gu, "_")
      .slice(0, 80) || "document"
  );
}

export async function listReceipts(
  client: SqlClient,
  workspaceId: string,
  transactionId: number,
): Promise<Receipt[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<RawReceipt>(
      `SELECT ${RECEIPT_COLUMNS} FROM transaction_receipts
        WHERE workspace_id = $1 AND transaction_id = $2 ORDER BY id`,
      [workspaceId, transactionId],
    );
    return rows.map(receiptOf);
  });
}

export async function getReceipt(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<Receipt | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<RawReceipt>(
      `SELECT ${RECEIPT_COLUMNS} FROM transaction_receipts WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    return row ? receiptOf(row) : null;
  });
}

export async function createReceipt(
  client: SqlClient,
  workspaceId: string,
  transactionId: number,
  file: { name: string; mime: string; size: number },
): Promise<Receipt | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const owned = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId],
    );
    if (!owned) return null;
    const mimeExtension: Record<string, string> = {
      "application/pdf": "pdf",
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    };
    const ext = mimeExtension[file.mime];
    if (!ext || !file.size || file.size > MAX_RECEIPT_FILE) return null;
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO transaction_receipts
         (workspace_id, transaction_id, file_name, original_name, mime, size)
       VALUES ($1, $2, '', $3, $4, $5) RETURNING id::text AS id`,
      [workspaceId, transactionId, file.name.slice(0, 200), file.mime, file.size],
    );
    if (!inserted) return null;
    const id = toNumber(inserted.id);
    const fileName = `${id}-${safeReceiptFileName(file.name)}.${ext}`;
    const updated = await tx.get<RawReceipt>(
      `UPDATE transaction_receipts SET file_name = $3
        WHERE workspace_id = $1 AND id = $2
        RETURNING ${RECEIPT_COLUMNS}`,
      [workspaceId, id, fileName],
    );
    if (!updated) return null;
    const receipt = receiptOf(updated);
    await audit(tx, workspaceId, "receipt.create", "transaction_receipts", id, null, {
      transactionId,
      originalName: receipt.originalName,
      mime: receipt.mime,
      size: receipt.size,
    });
    return receipt;
  });
}

export async function deleteReceipt(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<RawReceipt>(
      `SELECT ${RECEIPT_COLUMNS} FROM transaction_receipts WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row) return false;
    const receipt = receiptOf(row);
    await tx.query("DELETE FROM transaction_receipts WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
    const file = receiptPathFor(workspaceId, receipt);
    if (file) await queueFileCleanupIn(tx, file);
    await audit(
      tx,
      workspaceId,
      "receipt.delete",
      "transaction_receipts",
      id,
      {
        transactionId: receipt.transactionId,
        originalName: receipt.originalName,
      },
      null,
    );
    return true;
  });
}

export async function listImportSheetAccounts(
  client: SqlClient,
  workspaceId: string,
): Promise<{ accountNumber: string; provider: string; label: string | null }[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ accountNumber: string; provider: string; label: string | null }>(
      `SELECT account_number AS "accountNumber", MAX(provider) AS provider, MAX(label) AS label FROM (
         SELECT t.account_number, t.provider, bc.label
           FROM transactions t
           LEFT JOIN bank_credentials bc ON bc.id = t.credential_id
          WHERE t.workspace_id = $1
         UNION ALL
         SELECT account_number, 'cash', 'מזומן'
           FROM transactions WHERE workspace_id = $1 AND account_number = 'cash'
       ) grouped GROUP BY account_number ORDER BY account_number`,
      [workspaceId],
    );
    return rows;
  });
}

export async function listImportSheetTags(
  client: SqlClient,
  workspaceId: string,
): Promise<string[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ tag: string }>(
      "SELECT DISTINCT tag FROM transaction_tags WHERE workspace_id = $1 ORDER BY tag LIMIT 200",
      [workspaceId],
    );
    return rows.map((row) => row.tag);
  });
}

async function placeholderRunIn(
  tx: SqlClient,
  workspaceId: string,
  provider: string,
): Promise<number> {
  const existing = await tx.get<{ id: string }>(
    "SELECT id::text AS id FROM sync_runs WHERE workspace_id = $1 AND provider = $2 ORDER BY id LIMIT 1",
    [workspaceId, provider],
  );
  if (existing) return toNumber(existing.id);
  const inserted = await tx.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
     VALUES ($1, $2, '1970-01-01', '1970-01-01', 'completed', '1970-01-01') RETURNING id::text AS id`,
    [workspaceId, provider],
  );
  return toNumber(inserted?.id ?? 0);
}

export async function createSheetManualTransaction(
  client: SqlClient,
  workspaceId: string,
  input: SheetManualInput,
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const provider = input.account === "cash" ? "cash" : "manual";
    const signed = input.kind === "expense" ? -input.amount : input.amount;
    const credential =
      input.account === "cash"
        ? null
        : ((
            await tx.get<{ c: string }>(
              `SELECT credential_id::text AS c FROM transactions
                WHERE workspace_id = $1 AND account_number = $2 AND credential_id IS NOT NULL LIMIT 1`,
              [workspaceId, input.account],
            )
          )?.c ?? null);
    const runId = await placeholderRunIn(tx, workspaceId, provider);
    const row = await tx.get<{ id: string }>(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, memo, type, status, provider, credential_id,
          sync_run_id, dedup_hash, kind, owner, category_id, category_source, is_excluded,
          business_share_pct, merchant_key, memo_source, description_source)
       VALUES ($1, $2, $3::date, $3::date, $4, 'ILS', $4, 'ILS', $5, $6, 'normal', 'completed',
               $7, $8, $9, $10, $11, $12, $13, $14, false, $15, $16, 'user', 'user')
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.account,
        input.date,
        signed,
        input.description,
        input.memo,
        provider,
        credential,
        runId,
        `${provider}:${crypto.randomUUID()}`,
        input.kind,
        input.owner,
        input.categoryId,
        input.categoryId == null ? null : "user",
        input.businessSharePct,
        normalizeMerchant(input.description),
      ],
    );
    const id = toNumber(row?.id ?? 0);
    for (const tag of input.tags) {
      await tx.query(
        "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES ($1, $2, $3) ON CONFLICT (transaction_id, tag) DO NOTHING",
        [workspaceId, id, tag],
      );
    }
    return id;
  });
}

export async function insertSheetRows(
  client: SqlClient,
  workspaceId: string,
  account: string,
  rows: SheetInsertRow[],
): Promise<{ batchId: number; ids: number[]; added: number; flags: boolean[] }> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const runRow = await tx.get<{ id: string }>(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
       VALUES ($1, 'file', '1970-01-01', '1970-01-01', 'completed', '1970-01-01') RETURNING id::text AS id`,
      [workspaceId],
    );
    const batchId = toNumber(runRow?.id ?? 0);
    const credential =
      (
        await tx.get<{ c: string }>(
          `SELECT credential_id::text AS c FROM transactions
            WHERE workspace_id = $1 AND account_number = $2 AND credential_id IS NOT NULL LIMIT 1`,
          [workspaceId, account],
        )
      )?.c ?? null;
    const accountRows = await tx.all<{ id: string; provider: string }>(
      `SELECT id::text AS id, provider FROM accounts
        WHERE workspace_id = $1 AND number = $2
        ORDER BY CASE WHEN provider = 'file' THEN 1 ELSE 0 END`,
      [workspaceId, account],
    );
    const accountId = accountRows.length === 1 ? toNumber(accountRows[0].id) : null;
    const identity = accountId == null ? null : `${accountId}:${accountRows[0].provider}`;
    const hashCounts = new Map<string, number>();
    const ids: number[] = [];
    const flags: boolean[] = [];
    for (const row of rows) {
      const signed = row.kind === "expense" ? -row.amount : row.amount;
      const legacyHash = crypto
        .createHash("sha256")
        .update(
          [account, row.date, String(signed), "ILS", row.description, "", "", ""]
            .map((part) => part.replace(/[\\|]/g, "\\$&"))
            .join("|"),
        )
        .digest("hex");
      const identityHash =
        identity == null
          ? legacyHash
          : crypto
              .createHash("sha256")
              .update(
                [account, row.date, String(signed), "ILS", row.description, "", "", "", identity]
                  .map((part) => part.replace(/[\\|]/g, "\\$&"))
                  .join("|"),
              )
              .digest("hex");
      const legacyCount = toNumber(
        (
          await tx.get<{ count: string }>(
            "SELECT COUNT(*)::text AS count FROM transactions WHERE workspace_id = $1 AND dedup_hash = $2 AND account_number = $3",
            [workspaceId, legacyHash, account],
          )
        )?.count ?? 0,
      );
      const identityCount =
        identityHash === legacyHash
          ? legacyCount
          : toNumber(
              (
                await tx.get<{ count: string }>(
                  "SELECT COUNT(*)::text AS count FROM transactions WHERE workspace_id = $1 AND dedup_hash = $2 AND account_id IS NOT DISTINCT FROM $3",
                  [workspaceId, identityHash, accountId],
                )
              )?.count ?? 0,
            );
      const hash = identityCount > 0 || legacyCount === 0 ? identityHash : legacyHash;
      const seq = hashCounts.get(hash) ?? 0;
      hashCounts.set(hash, seq + 1);
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO transactions
           (workspace_id, account_number, account_id, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, memo, type, status, provider, credential_id,
            sync_run_id, dedup_hash, dedup_sequence, kind, category_id, category_source, needs_review,
            owner, business_share_pct, merchant_key)
         VALUES ($1, $2, $3, $4::date, $4::date, $5, 'ILS', $5, 'ILS', $6, $7, 'normal', 'completed',
                 'file', $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
         ON CONFLICT (workspace_id, dedup_hash, dedup_sequence) DO NOTHING
         RETURNING id::text AS id`,
        [
          workspaceId,
          account,
          accountId,
          row.date,
          signed,
          row.description,
          row.memo,
          credential,
          batchId,
          hash,
          seq,
          row.kind,
          row.categoryId,
          row.categoryId == null ? null : "user",
          row.categoryId == null,
          row.owner,
          row.businessSharePct,
          normalizeMerchant(row.description),
        ],
      );
      flags.push(Boolean(inserted));
      if (!inserted) continue;
      const id = toNumber(inserted.id);
      ids.push(id);
      for (const tag of row.tags) {
        await tx.query(
          "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES ($1, $2, $3) ON CONFLICT (transaction_id, tag) DO NOTHING",
          [workspaceId, id, tag],
        );
      }
      if (row.categoryId != null) {
        await recordMerchantCategory(
          tx,
          workspaceId,
          row.description,
          row.categoryId,
          row.kind,
          "user",
        );
      }
    }
    return { batchId, ids, added: ids.length, flags };
  });
}

export async function recordSheetImport(
  client: SqlClient,
  workspaceId: string,
  transactionIds: number[],
  skipped: number,
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      "INSERT INTO sheet_imports (workspace_id, added, skipped) VALUES ($1, $2, $3) RETURNING id::text AS id",
      [workspaceId, transactionIds.length, skipped],
    );
    const id = toNumber(row?.id ?? 0);
    for (const transactionId of transactionIds) {
      await tx.query(
        `INSERT INTO sheet_import_rows (sheet_import_id, transaction_id)
         VALUES ($1, $2) ON CONFLICT (sheet_import_id, transaction_id) DO NOTHING`,
        [id, transactionId],
      );
    }
    await audit(tx, workspaceId, "import.sheet.commit", "sheet_imports", id, null, {
      added: transactionIds.length,
      skipped,
    });
    return id;
  });
}

export async function deleteSheetImport(
  client: SqlClient,
  workspaceId: string,
  importId: number,
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM sheet_imports WHERE workspace_id = $1 AND id = $2",
      [workspaceId, importId],
    );
    if (!row) return 0;
    const idRows = await tx.all<{ transactionId: string }>(
      'SELECT transaction_id::text AS "transactionId" FROM sheet_import_rows WHERE sheet_import_id = $1',
      [importId],
    );
    const ids = idRows.map((r) => toNumber(r.transactionId));
    let count = 0;
    if (ids.length > 0) {
      const runs = await tx.all<{ id: string }>(
        `SELECT DISTINCT sync_run_id::text AS id FROM transactions
          WHERE workspace_id = $1 AND provider = 'file' AND id = ANY($2::bigint[])`,
        [workspaceId, ids],
      );
      await cleanDependenciesIn(tx, workspaceId, ids);
      const deleted = await tx.query(
        "DELETE FROM transactions WHERE workspace_id = $1 AND id = ANY($2::bigint[])",
        [workspaceId, ids],
      );
      count = deleted.rowCount ?? 0;
      for (const run of runs) {
        const left = await tx.get<{ n: string }>(
          "SELECT COUNT(*)::text AS n FROM transactions WHERE workspace_id = $1 AND sync_run_id = $2",
          [workspaceId, run.id],
        );
        if (toNumber(left?.n ?? 0) === 0) {
          await tx.query(
            "DELETE FROM sync_runs WHERE workspace_id = $1 AND id = $2 AND provider = 'file'",
            [workspaceId, run.id],
          );
        }
      }
    }
    await tx.query("DELETE FROM sheet_imports WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      importId,
    ]);
    await audit(tx, workspaceId, "import.sheet.undo", "sheet_imports", importId, null, {
      removed: count,
    });
    return count;
  });
}

export async function listImportReclassifyRows(
  client: SqlClient,
  workspaceId: string,
  scope: { batchId?: number; accountId?: number },
): Promise<
  {
    id: number;
    accountId: number | null;
    accountNumber: string;
    date: string;
    description: string;
    chargedAmount: number;
    kind: "expense" | "income" | "transfer";
    kindSource: string;
    categoryOrigin: string;
    categoryId: number | null;
    currency: string;
  }[]
> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const where = ["workspace_id = $1"];
    const params: SqlValue[] = [workspaceId];
    if (scope.batchId != null) {
      params.push(scope.batchId);
      where.push(`import_batch_id = $${params.length}`);
    }
    if (scope.accountId != null) {
      params.push(scope.accountId);
      where.push(`account_id = $${params.length}`);
    }
    const rows = await tx.all<{
      id: string;
      accountId: string | null;
      accountNumber: string;
      date: string;
      description: string;
      chargedAmount: string;
      kind: "expense" | "income" | "transfer";
      kindSource: string;
      categoryOrigin: string;
      categoryId: string | null;
      currency: string;
    }>(
      `SELECT id::text AS id, account_id::text AS "accountId", account_number AS "accountNumber",
              to_char(date, 'YYYY-MM-DD') AS date, description,
              charged_amount::text AS "chargedAmount", kind, kind_source AS "kindSource",
              category_origin AS "categoryOrigin", category_id::text AS "categoryId",
              COALESCE(charged_currency, original_currency) AS currency
         FROM transactions WHERE ${where.join(" AND ")}`,
      params,
    );
    return rows.map((row) => ({
      id: toNumber(row.id),
      accountId: row.accountId == null ? null : toNumber(row.accountId),
      accountNumber: row.accountNumber,
      date: row.date,
      description: row.description,
      chargedAmount: toNumber(row.chargedAmount),
      kind: row.kind,
      kindSource: row.kindSource,
      categoryOrigin: row.categoryOrigin,
      categoryId: row.categoryId == null ? null : toNumber(row.categoryId),
      currency: row.currency,
    }));
  });
}

export async function getImportAccountKind(
  client: SqlClient,
  workspaceId: string,
  accountId: number,
): Promise<"bank" | "card" | "other" | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ kind: "bank" | "card" | "other" }>(
      "SELECT kind FROM accounts WHERE workspace_id = $1 AND id = $2",
      [workspaceId, accountId],
    );
    return row?.kind ?? null;
  });
}

export async function hasImportCardCoverage(
  client: SqlClient,
  workspaceId: string,
  input: { id: number; date: string; amount: number },
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const tolerance = Math.max(0.05, Math.abs(input.amount) * 0.005);
    const single = await tx.get<{ found: number }>(
      `SELECT 1 AS found FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         JOIN transactions bill ON bill.id = $1
        WHERE t.workspace_id = $2 AND t.id <> $1 AND a.kind = 'card'
          AND ($4::date - t.date) BETWEEN 0 AND 45
          AND (
            t.linked_txn_id = $1 OR t.transfer_pair_id = $1
            OR (
              abs(abs(t.charged_amount) - $5) <= $6
              AND COALESCE(t.charged_currency, t.original_currency)
                = COALESCE(bill.charged_currency, bill.original_currency)
            )
          )
        LIMIT 1`,
      [input.id, workspaceId, input.id, input.date, Math.abs(input.amount), tolerance],
    );
    if (single) return true;
    const charges = await tx.all<{ accountId: string; amount: string }>(
      `SELECT t.account_id::text AS "accountId", abs(t.charged_amount)::text AS amount
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         JOIN transactions bill ON bill.id = $1
        WHERE t.workspace_id = $2 AND t.id <> $1 AND a.kind = 'card'
          AND t.status = 'completed' AND t.charged_amount < 0 AND NOT t.is_excluded
          AND COALESCE(t.charged_currency, t.original_currency)
            = COALESCE(bill.charged_currency, bill.original_currency)
          AND ($4::date - t.date) BETWEEN 0 AND 45
        ORDER BY t.account_id, t.date, t.id`,
      [input.id, workspaceId, input.id, input.date],
    );
    const target = Math.abs(input.amount);
    let accountId: number | null = null;
    let left = 0;
    let sum = 0;
    for (let right = 0; right < charges.length; right++) {
      const currentAccount = toNumber(charges[right].accountId);
      const amount = toNumber(charges[right].amount);
      if (currentAccount !== accountId) {
        accountId = currentAccount;
        left = right;
        sum = 0;
      }
      sum += amount;
      while (sum > target + tolerance && left <= right) {
        sum -= toNumber(charges[left].amount);
        left++;
      }
      if (Math.abs(sum - target) <= tolerance) return true;
    }
    return false;
  });
}

export async function hasImportTransferPair(
  client: SqlClient,
  workspaceId: string,
  input: {
    id: number;
    accountId: number | null;
    accountNumber: string;
    date: string;
    amount: number;
    currency: string;
  },
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ found: number }>(
      `SELECT 1 AS found FROM transactions
        WHERE workspace_id = $1 AND id <> $2 AND charged_amount = $3
          AND (
            ($4::bigint IS NOT NULL AND account_id IS NOT NULL AND account_id <> $4)
            OR (($4::bigint IS NULL OR account_id IS NULL) AND account_number <> $5)
          )
          AND COALESCE(charged_currency, original_currency) = $6
          AND ABS($7::date - date) <= 2
        LIMIT 1`,
      [
        workspaceId,
        input.id,
        -input.amount,
        input.accountId,
        input.accountNumber,
        input.currency,
        input.date,
      ],
    );
    return Boolean(row);
  });
}

export async function updateImportReclassifiedRow(
  client: SqlClient,
  workspaceId: string,
  id: number,
  input: {
    kind: "expense" | "income" | "transfer";
    kindSource: string;
    needsReview: boolean;
    clearCategory: boolean;
  },
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `UPDATE transactions
          SET kind = $3, kind_source = $4, needs_review = $5,
              category_id = CASE WHEN $6 THEN NULL ELSE category_id END,
              category_source = CASE WHEN $6 THEN NULL ELSE category_source END,
              category_origin = CASE WHEN $6 THEN 'none' ELSE category_origin END,
              updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, input.kind, input.kindSource, input.needsReview, input.clearCategory],
    );
  });
}
