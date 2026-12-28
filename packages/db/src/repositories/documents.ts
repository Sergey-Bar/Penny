// Document inbox, extraction, matching, application and vault storage repository.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { withWorkspace, type SqlClient } from "../client";
import {
  createImportBatch,
  createLegacySyncRun,
  finalizeBatch,
  insertBatchRow,
  insertImportTransaction,
  learnMerchantMemoryForBatch,
  setBatchPostCommitStatus,
  type ImportTransactionInsert,
} from "./import";

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

export interface InboxDocumentRow {
  id: number;
  fileName: string;
  originalName: string;
  mime: string;
  size: number;
  kind: string;
  status: string;
  confidence: number | null;
  error: string | null;
  createdAt: string;
  consent: boolean;
  usedAi: boolean;
}

interface Row {
  id: string;
  fileName: string;
  originalName: string;
  mime: string;
  size: string;
  kind: string;
  status: string;
  confidence: string | null;
  error: string | null;
  createdAt: string;
  consent: boolean;
  usedAi: boolean;
}

const rowOf = (row: Row): InboxDocumentRow => ({
  id: toNumber(row.id),
  fileName: row.fileName,
  originalName: row.originalName,
  mime: row.mime,
  size: toNumber(row.size),
  kind: row.kind,
  status: row.status,
  confidence: row.confidence == null ? null : toNumber(row.confidence),
  error: row.error,
  createdAt: row.createdAt,
  consent: row.consent,
  usedAi: row.usedAi,
});

const COLS = `id::text AS id, file_name AS "fileName", original_name AS "originalName", mime,
  size::text AS size, kind, status, confidence::text AS confidence, error,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
  consent, used_ai AS "usedAi"`;

export async function listInbox(
  client: SqlClient,
  workspaceId: string,
  options: { limit?: number; offset?: number; status?: string } = {},
): Promise<InboxDocumentRow[]> {
  const rawLimit = options.limit ?? 100;
  const limit = Math.min(500, Math.max(1, Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : 100));
  const rawOffset = options.offset ?? 0;
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0;
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = options.status
      ? await tx.all<Row>(
          `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND status = $2
           ORDER BY created_at DESC, id DESC LIMIT $3 OFFSET $4`,
          [workspaceId, options.status, limit, offset],
        )
      : await tx.all<Row>(
          `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1
           ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
          [workspaceId, limit, offset],
        );
    return rows.map(rowOf);
  });
}

export async function countPendingInbox(client: SqlClient, workspaceId: string): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM document_inbox
       WHERE workspace_id = $1 AND status IN ('pending','extracting','needs_review')`,
      [workspaceId],
    );
    return toNumber(row?.n ?? 0);
  });
}

export interface CreateInboxDocumentInput {
  originalName: string;
  mime: string;
  buffer: Buffer;
  kind: string;
}

export interface CreateInboxDocumentResult {
  document: InboxDocumentRow;
  duplicate: boolean;
}

function safeInboxFileName(name: string): string {
  const base = path
    .basename(name)
    .replace(/[^\p{L}\p{N}._-]+/gu, "_")
    .slice(0, 120);
  return base || "document";
}

export async function createInboxDocument(
  client: SqlClient,
  workspaceId: string,
  input: CreateInboxDocumentInput,
  storageRoot: string,
): Promise<CreateInboxDocumentResult> {
  const sha256 = crypto.createHash("sha256").update(input.buffer).digest("hex");
  return withWorkspace(client, workspaceId, async (tx) => {
    const existing = await tx.get<Row>(
      `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND sha256 = $2`,
      [workspaceId, sha256],
    );
    if (existing) return { document: rowOf(existing), duplicate: true };

    const fileName = `${sha256.slice(0, 16)}-${safeInboxFileName(input.originalName)}`;
    const dir = path.resolve(storageRoot, "inbox", workspaceId);
    const fullPath = path.resolve(dir, fileName);
    if (!fullPath.startsWith(dir + path.sep)) throw new Error("invalid inbox path");
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    if (!fs.existsSync(fullPath)) fs.writeFileSync(fullPath, input.buffer, { flag: "wx" });

    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO document_inbox
         (workspace_id, file_name, original_name, mime, size, sha256, kind, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
       RETURNING id::text AS id`,
      [
        workspaceId,
        fileName,
        input.originalName.slice(0, 240),
        input.mime.slice(0, 120),
        input.buffer.length,
        sha256,
        input.kind,
      ],
    );
    if (!inserted) throw new Error("Unable to create the inbox document");
    const document = await tx.get<Row>(
      `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, inserted.id],
    );
    if (!document) throw new Error("Unable to read the created inbox document");
    return { document: rowOf(document), duplicate: false };
  });
}

export async function getInboxDocument(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<InboxDocumentRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<Row>(
      `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    return row ? rowOf(row) : null;
  });
}

export interface VaultDocumentRow {
  id: number;
  name: string;
  category: string;
  mime: string;
  size: number;
  sha256: string;
  createdAt: string;
  expiresAt: string | null;
  tags: string[];
  owner: string | null;
  linkedType: string | null;
  linkedId: number | null;
}

export interface VaultMetadataInput {
  expiresAt: string | null;
  tags: string[];
  owner: string | null;
  linkedType: string | null;
  linkedId: number | null;
}

export interface VaultDocumentInsertInput extends VaultMetadataInput {
  name: string;
  category: string;
  mime: string;
  size: number;
  sha256: string;
}

interface VaultRow {
  id: string;
  name: string;
  category: string;
  mime: string;
  size: string;
  sha256: string;
  createdAt: string;
  expiresAt: string | null;
  tags: string;
  owner: string | null;
  linkedType: string | null;
  linkedId: string | null;
}

const VAULT_COLS = `id::text AS id, name, category, mime, size::text AS size, sha256,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
  to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "expiresAt",
  tags, owner, linked_type AS "linkedType", linked_id::text AS "linkedId"`;

const parseVaultTags = (raw: unknown): string[] => {
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((tag): tag is string => typeof tag === "string")
      : [];
  } catch {
    return [];
  }
};

const vaultRowOf = (row: VaultRow): VaultDocumentRow => ({
  id: toNumber(row.id),
  name: row.name,
  category: row.category,
  mime: row.mime,
  size: toNumber(row.size),
  sha256: row.sha256,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
  tags: parseVaultTags(row.tags),
  owner: row.owner,
  linkedType: row.linkedType,
  linkedId: row.linkedId == null ? null : toNumber(row.linkedId),
});

export async function listVaultDocuments(
  client: SqlClient,
  workspaceId: string,
  category?: string,
): Promise<VaultDocumentRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<VaultRow>(
      `SELECT ${VAULT_COLS}
         FROM vault_documents
        WHERE workspace_id = $1 AND deleted_at IS NULL
          AND ($2::text IS NULL OR category = $2)
        ORDER BY created_at DESC, id DESC`,
      [workspaceId, category ?? null],
    );
    return rows.map(vaultRowOf);
  });
}

export async function getVaultDocument(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<VaultDocumentRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<VaultRow>(
      `SELECT ${VAULT_COLS}
         FROM vault_documents
        WHERE workspace_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [workspaceId, id],
    );
    return row ? vaultRowOf(row) : null;
  });
}

/** Documents whose date is within the next `days` days; used for the vault reminder. */
export async function expiringVaultDocuments(
  client: SqlClient,
  workspaceId: string,
  days = 60,
): Promise<VaultDocumentRow[]> {
  const window = Math.max(0, Math.trunc(days));
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<VaultRow>(
      `SELECT ${VAULT_COLS}
         FROM vault_documents
        WHERE workspace_id = $1 AND deleted_at IS NULL AND expires_at IS NOT NULL
          AND (expires_at AT TIME ZONE 'UTC')::date >= CURRENT_DATE
          AND (expires_at AT TIME ZONE 'UTC')::date <= CURRENT_DATE + $2::int
        ORDER BY expires_at ASC`,
      [workspaceId, window],
    );
    return rows.map(vaultRowOf);
  });
}

export async function findVaultDocumentByHash(
  client: SqlClient,
  workspaceId: string,
  sha256: string,
  name: string,
): Promise<VaultDocumentRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<VaultRow>(
      `SELECT ${VAULT_COLS}
         FROM vault_documents
        WHERE workspace_id = $1 AND sha256 = $2 AND name = $3 AND deleted_at IS NULL`,
      [workspaceId, sha256, name],
    );
    return row ? vaultRowOf(row) : null;
  });
}

export async function updateVaultDocumentMetadata(
  client: SqlClient,
  workspaceId: string,
  id: number,
  metadata: VaultMetadataInput,
): Promise<VaultDocumentRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const updated = await tx.query(
      `UPDATE vault_documents
          SET expires_at = ($3::date)::timestamp AT TIME ZONE 'UTC',
              tags = $4, owner = $5, linked_type = $6, linked_id = $7::bigint
        WHERE workspace_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [
        workspaceId,
        id,
        metadata.expiresAt,
        JSON.stringify(metadata.tags),
        metadata.owner,
        metadata.linkedType,
        metadata.linkedId,
      ],
    );
    if ((updated.rowCount ?? 0) === 0) return null;
    const row = await tx.get<VaultRow>(
      `SELECT ${VAULT_COLS}
         FROM vault_documents
        WHERE workspace_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [workspaceId, id],
    );
    return row ? vaultRowOf(row) : null;
  });
}

export async function insertVaultDocument(
  client: SqlClient,
  workspaceId: string,
  input: VaultDocumentInsertInput,
): Promise<VaultDocumentRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO vault_documents
         (workspace_id, name, category, mime, size, sha256, expires_at, tags, owner, linked_type, linked_id)
       VALUES ($1, $2, $3, $4, $5, $6, ($7::date)::timestamp AT TIME ZONE 'UTC', $8, $9, $10, $11::bigint)
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.name,
        input.category,
        input.mime,
        input.size,
        input.sha256,
        input.expiresAt,
        JSON.stringify(input.tags),
        input.owner,
        input.linkedType,
        input.linkedId,
      ],
    );
    if (!inserted) return null;
    const row = await tx.get<VaultRow>(
      `SELECT ${VAULT_COLS}
         FROM vault_documents
        WHERE workspace_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [workspaceId, toNumber(inserted.id)],
    );
    return row ? vaultRowOf(row) : null;
  });
}

export async function deleteVaultDocumentRow(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query("DELETE FROM vault_documents WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
  });
}

export async function softDeleteVaultDocument(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const updated = await tx.query(
      `UPDATE vault_documents SET deleted_at = now()
        WHERE workspace_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [workspaceId, id],
    );
    return (updated.rowCount ?? 0) > 0;
  });
}

export async function inboxStatusCounts(
  client: SqlClient,
  workspaceId: string,
): Promise<{ status: string; count: number }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ status: string; n: string }>(
      "SELECT status, COUNT(*)::text AS n FROM document_inbox WHERE workspace_id = $1 GROUP BY status ORDER BY status",
      [workspaceId],
    );
    return rows.map((row) => ({ status: row.status, count: toNumber(row.n) }));
  });
}

export type InboxStatus = "needs_review" | "approved" | "rejected";

async function auditDocument(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  id: number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, 'document_inbox', $3, $4, $5)`,
    [
      workspaceId,
      action,
      String(id),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

/** Approve, reject or send a document back for review; records reviewed/applied timestamps and audit. */
export async function setInboxDocumentStatus(
  client: SqlClient,
  workspaceId: string,
  id: number,
  status: InboxStatus,
  result?: unknown,
): Promise<InboxDocumentRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<Row>(
      `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) return null;
    const applied = status === "approved" ? "now()" : "applied_at";
    await tx.query(
      `UPDATE document_inbox
          SET status = $3,
              reviewed_at = now(),
              applied_at = ${applied},
              result_json = COALESCE($4::jsonb, result_json)
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, status, result === undefined ? null : JSON.stringify(result)],
    );
    const after = await tx.get<Row>(
      `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const updated = after ? rowOf(after) : null;
    await auditDocument(tx, workspaceId, "documents.status", id, rowOf(before), updated);
    return updated;
  });
}

/** Link an inbox document to a workspace transaction inside result_json without touching the status. */
export async function matchInboxDocument(
  client: SqlClient,
  workspaceId: string,
  id: number,
  transactionId: number,
): Promise<InboxDocumentRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<Row>(
      `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) return null;
    const target = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId],
    );
    if (!target) return null;
    await tx.query(
      `UPDATE document_inbox
          SET result_json = COALESCE(result_json, '{}'::jsonb) || jsonb_build_object('matchedTransactionId', $3::bigint),
              reviewed_at = COALESCE(reviewed_at, now())
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, transactionId],
    );
    const after = await tx.get<Row>(
      `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const updated = after ? rowOf(after) : null;
    await auditDocument(tx, workspaceId, "documents.match", id, rowOf(before), {
      ...(updated ?? {}),
      matchedTransactionId: transactionId,
    });
    return updated;
  });
}

/** Apply an approved extraction; idempotent when the document was already applied. */
export async function applyInboxDocument(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<InboxDocumentRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<Row>(
      `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) return null;
    if (before.status !== "approved") {
      await tx.query(
        `UPDATE document_inbox SET status = 'approved', reviewed_at = COALESCE(reviewed_at, now()), applied_at = now()
          WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, id],
      );
    }
    const after = await tx.get<Row>(
      `SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const updated = after ? rowOf(after) : null;
    if (before.status !== "approved")
      await auditDocument(tx, workspaceId, "documents.apply", id, rowOf(before), updated);
    return updated;
  });
}

export interface InboxDocumentDetailRow extends InboxDocumentRow {
  extraction: unknown | null;
  result: Record<string, unknown> | null;
}

const parseJsonValue = <T>(raw: unknown): T | null => {
  if (raw == null) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  return raw as T;
};

/** One inbox document with its stored extraction and apply result. */
export async function getInboxDocumentDetail(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<InboxDocumentDetailRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<Row & { extractionJson: unknown; resultJson: unknown }>(
      `SELECT ${COLS}, extraction_json AS "extractionJson", result_json AS "resultJson"
         FROM document_inbox WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row) return null;
    return {
      ...rowOf(row),
      extraction: parseJsonValue<unknown>(row.extractionJson),
      result: parseJsonValue<Record<string, unknown>>(row.resultJson),
    };
  });
}

/** Mark a reviewed document applied with its result; idempotent once already approved. */
export async function markInboxAppliedDocument(
  client: SqlClient,
  workspaceId: string,
  id: number,
  result: Record<string, unknown>,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const updated = await tx.query(
      `UPDATE document_inbox
          SET status = 'approved', result_json = $3::jsonb, applied_at = now(),
              reviewed_at = COALESCE(reviewed_at, now()), error = NULL
        WHERE workspace_id = $1 AND id = $2 AND status <> 'approved'`,
      [workspaceId, id, JSON.stringify(result)],
    );
    return (updated.rowCount ?? 0) > 0;
  });
}

/** Return an applied document to review after its created records were undone. */
export async function reopenInboxDocument(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const updated = await tx.query(
      `UPDATE document_inbox
          SET status = 'needs_review', result_json = NULL, applied_at = NULL
        WHERE workspace_id = $1 AND id = $2 AND status = 'approved'`,
      [workspaceId, id],
    );
    return (updated.rowCount ?? 0) > 0;
  });
}

export async function rejectInboxDocument(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const updated = await tx.query(
      `UPDATE document_inbox SET status = 'rejected', reviewed_at = now()
        WHERE workspace_id = $1 AND id = $2
          AND status IN ('pending','extracting','needs_review','failed')`,
      [workspaceId, id],
    );
    return (updated.rowCount ?? 0) > 0;
  });
}

export async function setInboxDocumentKind(
  client: SqlClient,
  workspaceId: string,
  id: number,
  kind: string,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const updated = await tx.query(
      "UPDATE document_inbox SET kind = $3 WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id, kind],
    );
    return (updated.rowCount ?? 0) > 0;
  });
}

/** Delete a pending/rejected inbox row and return its stored file name for local cleanup. */
export async function deleteInboxDocument(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ fileName: string; status: string }>(
      `SELECT file_name AS "fileName", status FROM document_inbox
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row || row.status === "approved") return null;
    const deleted = await tx.query(
      "DELETE FROM document_inbox WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    return (deleted.rowCount ?? 0) > 0 ? row.fileName : null;
  });
}

/** Append the legacy document apply/undo audit row with the caller's actor name. */
export async function recordInboxAudit(
  client: SqlClient,
  workspaceId: string,
  actor: string,
  action: string,
  id: number,
  after: unknown,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, $2, $3, 'document_inbox', $4, $5::jsonb)`,
      [
        workspaceId,
        actor.slice(0, 80),
        action.slice(0, 120),
        String(id).slice(0, 120),
        after == null ? null : JSON.stringify(after),
      ],
    );
  });
}

export interface ReceiptCandidateRow {
  id: number;
  date: string;
  description: string;
  amount: number;
}

/** Expense candidates in the amount and date window for receipt matching. */
export async function findReceiptCandidates(
  client: SqlClient,
  workspaceId: string,
  input: { minAmount: number; maxAmount: number; from: string; to: string },
): Promise<ReceiptCandidateRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      date: string;
      description: string;
      amount: string;
    }>(
      `SELECT id::text AS id, to_char(date, 'YYYY-MM-DD') AS date, description,
              ABS(charged_amount)::text AS amount
         FROM transactions
        WHERE workspace_id = $1 AND kind = 'expense' AND status = 'completed'
          AND NOT is_excluded
          AND ABS(charged_amount) BETWEEN $2 AND $3
          AND date >= $4::date AND date <= $5::date
        ORDER BY id`,
      [workspaceId, input.minAmount, input.maxAmount, input.from, input.to],
    );
    return rows.map((row) => ({
      id: toNumber(row.id),
      date: row.date,
      description: row.description,
      amount: toNumber(row.amount),
    }));
  });
}

export async function transactionExists(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    return row != null;
  });
}

export interface DocumentStatementTransactionInput {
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
  dedupHash: string;
  dedupHashLegacy: string;
  dedupSequence: number;
  kind: "expense" | "income" | "transfer";
  needsReview: boolean;
  businessSharePct: number;
  owner: string | null;
  origin: "file" | "manual";
  kindSource: string;
  memoSource: string;
  categoryOrigin: string;
  merchantKey: string;
  tags: string[];
  excluded?: boolean;
}

export interface DocumentStatementRowInput {
  rowIndex: number;
  status: "added" | "duplicate" | "skipped" | "error";
  reasonCode?: string | null;
  reasonDetail?: string | null;
  transaction?: DocumentStatementTransactionInput;
}

export interface DocumentStatementImportInput {
  accountId: number;
  origin: "document";
  fileName: string | null;
  sourceFormat: string | null;
  groupId?: string | null;
  rows: DocumentStatementRowInput[];
}

export interface DocumentStatementImportResult {
  batchId: number;
  added: number;
  duplicates: number;
  skipped: number;
  errors: number;
}

/** Persist an approved statement extraction as one import batch and its transactions. */
export async function writeDocumentStatementImport(
  client: SqlClient,
  workspaceId: string,
  input: DocumentStatementImportInput,
): Promise<DocumentStatementImportResult> {
  const result = await withWorkspace(client, workspaceId, async (tx) => {
    const account = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM accounts WHERE workspace_id = $1 AND id = $2",
      [workspaceId, input.accountId],
    );
    if (!account) throw new Error("account is required");
    const syncRunId = await createLegacySyncRun(tx, workspaceId, input.fileName, "file");
    const batchId = await createImportBatch(tx, workspaceId, {
      accountId: input.accountId,
      syncRunId,
      origin: input.origin,
      fileName: input.fileName,
      sourceFormat: input.sourceFormat,
      groupId: input.groupId ?? `g_${crypto.randomUUID()}`,
      chunkIndex: 0,
      postCommitStatus: "pending",
    });
    const counts = { added: 0, duplicates: 0, skipped: 0, errors: 0 };
    for (const row of input.rows) {
      if (row.status === "error") {
        counts.errors += 1;
        await insertBatchRow(tx, workspaceId, {
          batchId,
          transactionId: null,
          rowIndex: row.rowIndex,
          status: "error",
          reasonCode: row.reasonCode ?? null,
          reasonDetail: row.reasonDetail ?? null,
        });
        continue;
      }
      if (row.status === "skipped") {
        counts.skipped += 1;
        await insertBatchRow(tx, workspaceId, {
          batchId,
          transactionId: null,
          rowIndex: row.rowIndex,
          status: "skipped",
          reasonCode: row.reasonCode ?? null,
          reasonDetail: row.reasonDetail ?? null,
        });
        continue;
      }
      if (row.status === "duplicate" || !row.transaction) {
        counts.duplicates += 1;
        await insertBatchRow(tx, workspaceId, {
          batchId,
          transactionId: null,
          rowIndex: row.rowIndex,
          status: "duplicate",
          reasonCode: row.reasonCode ?? "duplicate",
          reasonDetail: row.reasonDetail ?? null,
        });
        continue;
      }
      const t = row.transaction;
      const insert: ImportTransactionInsert = {
        accountNumber: t.accountNumber,
        accountId: t.accountId,
        date: t.date,
        processedDate: t.processedDate || t.date,
        originalAmount: t.originalAmount,
        originalCurrency: t.originalCurrency,
        chargedAmount: t.chargedAmount,
        chargedCurrency: t.chargedCurrency,
        description: t.description,
        memo: t.memo,
        type: t.type,
        identifier: t.identifier,
        installmentNumber: t.installmentNumber,
        installmentTotal: t.installmentTotal,
        categoryId: t.categoryId,
        categorySource: t.categorySource,
        provider: t.provider,
        syncRunId,
        dedupHash: t.dedupHash,
        dedupHashLegacy: t.dedupHashLegacy,
        dedupSequence: t.dedupSequence,
        kind: t.kind,
        needsReview: t.needsReview,
        businessSharePct: t.businessSharePct,
        owner: t.owner,
        origin: t.origin,
        importBatchId: batchId,
        importRowIndex: row.rowIndex,
        kindSource: t.kindSource,
        memoSource: t.memoSource,
        categoryOrigin: t.categoryOrigin,
        merchantKey: t.merchantKey,
        tags: t.tags,
      };
      const transactionId = await insertImportTransaction(tx, workspaceId, insert);
      if (transactionId == null) {
        counts.duplicates += 1;
        await insertBatchRow(tx, workspaceId, {
          batchId,
          transactionId: null,
          rowIndex: row.rowIndex,
          status: "duplicate",
          reasonCode: "duplicate",
        });
        continue;
      }
      if (t.excluded) {
        await tx.query(
          `UPDATE transactions SET is_excluded = true, updated_at = now()
            WHERE workspace_id = $1 AND id = $2`,
          [workspaceId, transactionId],
        );
      }
      counts.added += 1;
      await insertBatchRow(tx, workspaceId, {
        batchId,
        transactionId,
        rowIndex: row.rowIndex,
        status: "added",
        reasonCode: row.reasonCode ?? null,
        reasonDetail: row.reasonDetail ?? null,
      });
    }
    await finalizeBatch(tx, workspaceId, batchId, counts);
    return { batchId, ...counts };
  });
  try {
    await setBatchPostCommitStatus(client, workspaceId, result.batchId, "running");
    await learnMerchantMemoryForBatch(client, workspaceId, result.batchId, { incrementHits: true });
    await setBatchPostCommitStatus(client, workspaceId, result.batchId, "completed");
  } catch (error) {
    await setBatchPostCommitStatus(
      client,
      workspaceId,
      result.batchId,
      "failed",
      error instanceof Error ? error.message.slice(0, 500) : "post-commit failed",
    );
    throw error;
  }
  return result;
}

export interface PensionReportProductPayload {
  assetKey: string;
  name: string;
  type: "pension" | "study_fund" | "provident";
  balance: number;
  feeDeposit: number | null;
  feeBalance: number | null;
  regularDeposit: number | null;
  details: Record<string, unknown>;
}

export interface PensionReportInsurancePayload {
  name: string;
  kind: string;
  provider: string;
  policyNumber: string;
  premium: number;
  startDate: string | null;
  matchPattern: string | null;
  coverage: number | null;
  notes: string | null;
  agentName?: string | null;
  agentPhone?: string | null;
}

export interface PensionReportImportPayload {
  asOf: string;
  member: string;
  source: string;
  fileName: string | null;
  issuedAt: string | null;
  totalSavings: number;
  summary: Record<string, unknown>;
  products: PensionReportProductPayload[];
  insurance: PensionReportInsurancePayload[];
}

export interface PensionReportImportResult {
  products: number;
  created: number;
  updated: number;
  policies: number;
  policiesCreated: number;
  reportId: number;
}

/** Import an extracted pension report: report header, product assets, snapshots and insurance. */
export async function importPensionReportData(
  client: SqlClient,
  workspaceId: string,
  payload: PensionReportImportPayload,
): Promise<PensionReportImportResult> {
  return withWorkspace(client, workspaceId, async (tx) => {
    let created = 0;
    let updated = 0;
    let policiesCreated = 0;
    const saved = await tx.get<{ id: string }>(
      `INSERT INTO pension_reports
         (workspace_id, as_of, member, source, file_name, issued_at, total_savings, products, summary)
       VALUES ($1, $2::date, $3, $4, $5, $6::timestamptz, $7, $8, $9)
       ON CONFLICT (workspace_id, as_of, member, source) DO UPDATE SET
         file_name = EXCLUDED.file_name, issued_at = EXCLUDED.issued_at,
         total_savings = EXCLUDED.total_savings, products = EXCLUDED.products,
         summary = EXCLUDED.summary, imported_at = now()
       RETURNING id::text AS id`,
      [
        workspaceId,
        payload.asOf,
        payload.member,
        payload.source,
        payload.fileName,
        payload.issuedAt,
        payload.totalSavings,
        payload.products.length,
        JSON.stringify(payload.summary),
      ],
    );
    const reportId = toNumber(saved?.id ?? 0);
    for (const product of payload.products) {
      const details = JSON.stringify({ ...product.details, reportId });
      const existing = await tx.get<{ id: string }>(
        "SELECT id::text AS id FROM assets WHERE workspace_id = $1 AND note = $2 LIMIT 1",
        [workspaceId, product.assetKey],
      );
      let assetId: number;
      if (existing) {
        assetId = toNumber(existing.id);
        await tx.query(
          `UPDATE assets
              SET manual_value = $3, is_liability = false, fee_deposit = $4,
                  fee_balance = $5, monthly_deposit = $6, details = $7::jsonb
            WHERE workspace_id = $1 AND id = $2`,
          [
            workspaceId,
            assetId,
            product.balance,
            product.feeDeposit,
            product.feeBalance,
            product.regularDeposit,
            details,
          ],
        );
        updated += 1;
      } else {
        const inserted = await tx.get<{ id: string }>(
          `INSERT INTO assets
             (workspace_id, name, type, currency, manual_value, liquid, is_liability, note,
              fee_deposit, fee_balance, monthly_deposit, details)
           VALUES ($1, $2, $3, 'ILS', $4, false, false, $5, $6, $7, $8, $9::jsonb)
           RETURNING id::text AS id`,
          [
            workspaceId,
            product.name,
            product.type,
            product.balance,
            product.assetKey,
            product.feeDeposit,
            product.feeBalance,
            product.regularDeposit,
            details,
          ],
        );
        assetId = toNumber(inserted?.id ?? 0);
        created += 1;
      }
      await tx.query(
        `INSERT INTO asset_snapshots (asset_id, date, value_ils)
         VALUES ($1, $2::date, $3)
         ON CONFLICT (asset_id, date) DO UPDATE SET value_ils = EXCLUDED.value_ils`,
        [assetId, payload.asOf, product.balance],
      );
    }
    for (const insurance of payload.insurance) {
      const existing = await tx.get<{
        id: string;
        coverage: string | null;
      }>(
        `SELECT id::text AS id, coverage::text AS coverage
           FROM insurance_policies
          WHERE workspace_id = $1 AND name = $2
            AND COALESCE(provider, '') = $3 AND COALESCE(policy_number, '') = $4`,
        [workspaceId, insurance.name, insurance.provider, insurance.policyNumber],
      );
      if (existing) {
        await tx.query(
          `UPDATE insurance_policies SET
             kind = $3, monthly_premium = $4,
             start_date = COALESCE($5::date, start_date),
             coverage = COALESCE($6, coverage),
             notes = CASE WHEN notes IS NULL OR notes = '' THEN $7 ELSE notes END,
             match_pattern = CASE WHEN match_pattern IS NULL OR match_pattern = ''
               THEN $8 ELSE match_pattern END,
             agent_name = CASE WHEN agent_name IS NULL OR agent_name = ''
               THEN $9 ELSE agent_name END,
             agent_phone = CASE WHEN agent_phone IS NULL OR agent_phone = ''
               THEN $10 ELSE agent_phone END,
             updated_at = now()
           WHERE workspace_id = $1 AND id = $2`,
          [
            workspaceId,
            Number(existing.id),
            insurance.kind,
            insurance.premium,
            insurance.startDate,
            existing.coverage == null ? insurance.coverage : null,
            insurance.notes,
            insurance.matchPattern,
            insurance.agentName ?? null,
            insurance.agentPhone ?? null,
          ],
        );
      } else {
        await tx.query(
          `INSERT INTO insurance_policies
             (workspace_id, name, kind, provider, monthly_premium, policy_number, start_date,
              match_pattern, coverage, notes, agent_name, agent_phone, insured, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9, $10, $11, $12, $13, now())`,
          [
            workspaceId,
            insurance.name,
            insurance.kind,
            insurance.provider,
            insurance.premium,
            insurance.policyNumber,
            insurance.startDate,
            insurance.matchPattern,
            insurance.coverage,
            insurance.notes,
            insurance.agentName ?? null,
            insurance.agentPhone ?? null,
            payload.member || null,
          ],
        );
        policiesCreated += 1;
      }
    }
    return {
      products: payload.products.length,
      created,
      updated,
      policies: payload.insurance.length,
      policiesCreated,
      reportId,
    };
  });
}

export interface PensionReportRecord {
  id: number;
  asOf: string;
  member: string;
  source: string;
  fileName: string | null;
  issuedAt: string | null;
  totalSavings: number;
  products: number;
  importedAt: string;
}

/** The last pension imports, newest first, for the settings page. */
export async function listPensionReportsData(
  client: SqlClient,
  workspaceId: string,
  limit = 6,
): Promise<PensionReportRecord[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 50);
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      asOf: string;
      member: string;
      source: string;
      fileName: string | null;
      issuedAt: string | null;
      totalSavings: string;
      products: string;
      importedAt: string;
    }>(
      `SELECT id::text AS id, as_of::text AS "asOf", member, source, file_name AS "fileName",
              to_char(issued_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "issuedAt",
              total_savings::text AS "totalSavings", products::text AS products,
              to_char(imported_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "importedAt"
         FROM pension_reports WHERE workspace_id = $1
        ORDER BY as_of DESC, id DESC LIMIT $2`,
      [workspaceId, safeLimit],
    );
    return rows.map((r) => ({
      id: toNumber(r.id),
      asOf: r.asOf,
      member: r.member,
      source: r.source,
      fileName: r.fileName,
      issuedAt: r.issuedAt,
      totalSavings: toNumber(r.totalSavings),
      products: toNumber(r.products),
      importedAt: r.importedAt,
    }));
  });
}

export interface InsuranceDocumentCreateResult {
  id: number;
  policyId: number;
  fileName: string;
  originalName: string;
  mime: string;
  size: number;
}

const INSURANCE_DOC_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const MAX_INSURANCE_DOC_SIZE = 40 * 1024 * 1024;

function safeDocumentName(name: string): string {
  return (
    name
      .replace(/\.[^.]+$/, "")
      .replace(/[^\p{L}\p{N}._-]+/gu, "_")
      .slice(0, 80) || "document"
  );
}

/** Create the insurance document row for a policy; the caller writes the file under the policy folder. */
export async function createInsuranceDocument(
  client: SqlClient,
  workspaceId: string,
  policyId: number,
  file: { name: string; mime: string; size: number },
): Promise<InsuranceDocumentCreateResult | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const owned = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM insurance_policies WHERE workspace_id = $1 AND id = $2",
      [workspaceId, policyId],
    );
    if (!owned) return null;
    const ext = INSURANCE_DOC_MIME[file.mime];
    if (!ext || !file.size || file.size > MAX_INSURANCE_DOC_SIZE) return null;
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO insurance_documents
         (workspace_id, policy_id, file_name, original_name, mime, size)
       VALUES ($1, $2, '', $3, $4, $5)
       RETURNING id::text AS id`,
      [workspaceId, policyId, file.name.slice(0, 200), file.mime, file.size],
    );
    if (!inserted) return null;
    const id = toNumber(inserted.id);
    const fileName = `${id}-${safeDocumentName(file.name)}.${ext}`;
    await tx.query(
      "UPDATE insurance_documents SET file_name = $3 WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id, fileName],
    );
    return {
      id,
      policyId,
      fileName,
      originalName: file.name.slice(0, 200),
      mime: file.mime,
      size: file.size,
    };
  });
}
