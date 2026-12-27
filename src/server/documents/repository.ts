import "server-only";

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { SqlClient } from "@penny/db";
import { dataDir } from "../lib/data-dir";
import type {
  DocumentExtraction,
  DocumentKind,
  DocumentStatus,
  InboxDetail,
  InboxDocument,
} from "@/lib/documents";

export type { DocumentKind, DocumentStatus, InboxDocument } from "@/lib/documents";

interface Row {
  id: number;
  file_name: string;
  original_name: string;
  mime: string;
  size: number;
  kind: DocumentKind;
  status: DocumentStatus;
  confidence: number | null;
  error: string | null;
  created_at: string;
  consent: number;
  used_ai: number;
}

const COLUMNS = `id, file_name, original_name, mime, size, kind, status, confidence, error, created_at, consent, used_ai`;

const rowOf = (row: Row): InboxDocument => ({
  id: row.id,
  fileName: row.file_name,
  originalName: row.original_name,
  mime: row.mime,
  size: row.size,
  kind: row.kind,
  status: row.status,
  confidence: row.confidence,
  error: row.error,
  createdAt: row.created_at,
  consent: !!row.consent,
  usedAi: !!row.used_ai,
});

export async function listInbox(
  client: SqlClient,
  workspaceId: number,
  options: { limit?: number; offset?: number; status?: DocumentStatus } = {},
): Promise<InboxDocument[]> {
  const limit = Math.min(500, Math.max(1, options.limit ?? 100));
  const offset = Math.max(0, Math.trunc(options.offset ?? 0));
  if (options.status) {
    const rows = await client.all<Row>(
      `SELECT ${COLUMNS} FROM document_inbox WHERE workspace_id = $1 AND status = $2
       ORDER BY created_at DESC, id DESC LIMIT $3 OFFSET $4`,
      [workspaceId, options.status, limit, offset],
    );
    return rows.map(rowOf);
  }
  const rows = await client.all<Row>(
    `SELECT ${COLUMNS} FROM document_inbox WHERE workspace_id = $1
     ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
    [workspaceId, limit, offset],
  );
  return rows.map(rowOf);
}

export async function countPendingInbox(
  client: SqlClient,
  workspaceId: number,
): Promise<number> {
  const row = await client.get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM document_inbox
     WHERE workspace_id = $1 AND status IN ('pending', 'extracting', 'needs_review')`,
    [workspaceId],
  );
  return row?.n ?? 0;
}

export function inboxFilePath(workspaceId: number, fileName: string): string {
  const dir = path.resolve(dataDir(), "inbox", String(workspaceId));
  const file = path.resolve(dir, fileName);
  if (!file.startsWith(dir + path.sep)) throw new Error("invalid inbox path");
  return file;
}

export async function findInboxBySha(
  client: SqlClient,
  workspaceId: number,
  sha256: string,
): Promise<InboxDocument | null> {
  const row = await client.get<Row>(
    `SELECT ${COLUMNS} FROM document_inbox WHERE workspace_id = $1 AND sha256 = $2`,
    [workspaceId, sha256],
  );
  return row ? rowOf(row) : null;
}

export interface CreateInboxInput {
  originalName: string;
  mime: string;
  buffer: Buffer;
  kind: DocumentKind;
}

export interface CreateInboxResult {
  document: InboxDocument;
  duplicate: boolean;
}

const safeName = (name: string): string => {
  const base = path
    .basename(name)
    .replace(/[^\p{L}\p{N}._-]+/gu, "_")
    .slice(0, 120);
  return base || "document";
};

export async function createInbox(
  client: SqlClient,
  workspaceId: number,
  input: CreateInboxInput,
): Promise<CreateInboxResult> {
  const sha256 = createHash("sha256").update(input.buffer).digest("hex");
  const existing = await client.get<Row>(
    `SELECT ${COLUMNS} FROM document_inbox WHERE workspace_id = $1 AND sha256 = $2`,
    [workspaceId, sha256],
  );
  if (existing) return { document: rowOf(existing), duplicate: true };

  const fileName = `${sha256.slice(0, 16)}-${safeName(input.originalName)}`;
  const fullPath = inboxFilePath(workspaceId, fileName);
  mkdirSync(path.dirname(fullPath), { recursive: true });
  if (!existsSync(fullPath)) writeFileSync(fullPath, input.buffer, { flag: "wx" });

  const { rows } = await client.query<{ id: number }>(
    `INSERT INTO document_inbox
       (workspace_id, file_name, original_name, mime, size, sha256, kind, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
     RETURNING id`,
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
  const doc = await client.get<Row>(`SELECT ${COLUMNS} FROM document_inbox WHERE id = $1`, [
    rows[0].id,
  ]);
  return { document: rowOf(doc!), duplicate: false };
}

export async function getInboxDetail(
  client: SqlClient,
  workspaceId: number,
  id: number,
): Promise<InboxDetail | null> {
  const row = await client.get<
    Row & { extraction_json: string | null; result_json: string | null }
  >(
    `SELECT ${COLUMNS}, extraction_json, result_json FROM document_inbox
     WHERE workspace_id = $1 AND id = $2`,
    [workspaceId, id],
  );
  if (!row) return null;
  return {
    ...rowOf(row),
    extraction: parseJson<DocumentExtraction>(row.extraction_json),
    result: parseJson<Record<string, unknown>>(row.result_json),
  };
}

function parseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readInboxFile(workspaceId: number, doc: InboxDocument): Buffer | null {
  try {
    const file = inboxFilePath(workspaceId, doc.fileName);
    return existsSync(file) ? readFileSync(file) : null;
  } catch {
    return null;
  }
}

export interface ExtractionUpdate {
  status: DocumentStatus;
  kind?: DocumentKind;
  confidence?: number | null;
  extraction?: DocumentExtraction | null;
  error?: string | null;
  consent?: boolean;
  usedAi?: boolean;
}

export async function saveExtraction(
  client: SqlClient,
  workspaceId: number,
  id: number,
  update: ExtractionUpdate,
): Promise<boolean> {
  const { rowCount } = await client.query(
    `UPDATE document_inbox SET status = $1, kind = COALESCE($2, kind), confidence = $3,
       extraction_json = $4, error = $5, consent = COALESCE($6, consent),
       used_ai = COALESCE($7, used_ai), reviewed_at = CASE WHEN $8 = 'needs_review' THEN now() ELSE reviewed_at END
     WHERE workspace_id = $9 AND id = $10`,
    [
      update.status,
      update.kind ?? null,
      update.confidence ?? null,
      update.extraction ? JSON.stringify(update.extraction) : null,
      update.error ?? null,
      update.consent == null ? null : update.consent ? 1 : 0,
      update.usedAi == null ? null : update.usedAi ? 1 : 0,
      update.status,
      workspaceId,
      id,
    ],
  );
  return rowCount > 0;
}

export async function setInboxKind(
  client: SqlClient,
  workspaceId: number,
  id: number,
  kind: DocumentKind,
): Promise<boolean> {
  const { rowCount } = await client.query(
    "UPDATE document_inbox SET kind = $1 WHERE workspace_id = $2 AND id = $3",
    [kind, workspaceId, id],
  );
  return rowCount > 0;
}

export async function markInboxApplied(
  client: SqlClient,
  workspaceId: number,
  id: number,
  result: Record<string, unknown>,
): Promise<boolean> {
  const { rowCount } = await client.query(
    `UPDATE document_inbox SET status = 'approved', result_json = $1, applied_at = now(),
       reviewed_at = COALESCE(reviewed_at, now()), error = NULL
     WHERE workspace_id = $2 AND id = $3 AND status != 'approved'`,
    [JSON.stringify(result), workspaceId, id],
  );
  return rowCount > 0;
}

/** Return an approved proposal to review after its records were undone. */
export async function reopenInbox(
  client: SqlClient,
  workspaceId: number,
  id: number,
): Promise<boolean> {
  const { rowCount } = await client.query(
    `UPDATE document_inbox SET status = 'needs_review', result_json = NULL, applied_at = NULL
     WHERE workspace_id = $1 AND id = $2 AND status = 'approved'`,
    [workspaceId, id],
  );
  return rowCount > 0;
}

export async function markInboxRejected(
  client: SqlClient,
  workspaceId: number,
  id: number,
): Promise<boolean> {
  const { rowCount } = await client.query(
    `UPDATE document_inbox SET status = 'rejected', reviewed_at = now()
     WHERE workspace_id = $1 AND id = $2 AND status IN ('pending', 'extracting', 'needs_review', 'failed')`,
    [workspaceId, id],
  );
  return rowCount > 0;
}

export async function markInboxFailed(
  client: SqlClient,
  workspaceId: number,
  id: number,
  error: string,
): Promise<boolean> {
  const { rowCount } = await client.query(
    `UPDATE document_inbox SET status = 'failed', error = $1, reviewed_at = now()
     WHERE workspace_id = $2 AND id = $3`,
    [error.slice(0, 300), workspaceId, id],
  );
  return rowCount > 0;
}

export async function deleteInbox(
  client: SqlClient,
  workspaceId: number,
  id: number,
): Promise<boolean> {
  const row = await client.get<{ file_name: string; status: DocumentStatus }>(
    "SELECT file_name, status FROM document_inbox WHERE workspace_id = $1 AND id = $2",
    [workspaceId, id],
  );
  if (!row || row.status === "approved") return false;
  rmSync(inboxFilePath(workspaceId, row.file_name), { force: true });
  const { rowCount } = await client.query(
    "DELETE FROM document_inbox WHERE workspace_id = $1 AND id = $2",
    [workspaceId, id],
  );
  return rowCount > 0;
}
