import "server-only";

import { createHash } from "node:crypto";
import { basename } from "node:path";
import {
  countPendingInbox as countPendingInboxPg,
  deleteInboxDocument,
  getInboxDocumentDetail,
  inWorkspace,
  listInbox as listInboxPg,
  markInboxAppliedDocument,
  rejectInboxDocument,
  reopenInboxDocument,
  setInboxDocumentKind,
  type InboxDocumentRow,
} from "@penny/db";
import { getStoragePort, normalizeStoragePath } from "@/server/storage";
import { requireV3Database } from "@/server/v3/db";
import type {
  DocumentExtraction,
  DocumentKind,
  DocumentStatus,
  InboxDetail,
  InboxDocument,
} from "@/lib/documents";

export type { DocumentKind, DocumentStatus, InboxDocument } from "@/lib/documents";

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

const COLS = `id::text AS id, file_name AS "fileName", original_name AS "originalName", mime,
  size::text AS size, kind, status, confidence::text AS confidence, error,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
  consent, used_ai AS "usedAi"`;

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

const rowOf = (row: Row | InboxDocumentRow): InboxDocument => ({
  id: toNumber(row.id),
  fileName: row.fileName,
  originalName: row.originalName,
  mime: row.mime,
  size: toNumber(row.size),
  kind: row.kind as DocumentKind,
  status: row.status as DocumentStatus,
  confidence: row.confidence == null ? null : toNumber(row.confidence),
  error: row.error,
  createdAt: row.createdAt,
  consent: row.consent,
  usedAi: row.usedAi,
});

export async function listInbox(
  workspaceId: number,
  options: { limit?: number; offset?: number; status?: DocumentStatus } = {},
): Promise<InboxDocument[]> {
  const rows = await listInboxPg(requireV3Database(), String(workspaceId), options);
  return rows.map(rowOf);
}

export async function countPendingInbox(workspaceId: number): Promise<number> {
  return countPendingInboxPg(requireV3Database(), String(workspaceId));
}

export function inboxFilePath(workspaceId: number, fileName: string): string {
  const base = `inbox/${workspaceId}`;
  const path = normalizeStoragePath(`${base}/${fileName}`);
  if (!path.startsWith(`${base}/`)) throw new Error("invalid inbox path");
  return path;
}

export async function findInboxBySha(
  workspaceId: number,
  sha256: string,
): Promise<InboxDocument | null> {
  const row = await inWorkspace(requireV3Database(), workspaceId, (tx) =>
    tx.get<Row>(`SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND sha256 = $2`, [
      workspaceId,
      sha256,
    ]),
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
  const base = basename(name)
    .replace(/[^\p{L}\p{N}._-]+/gu, "_")
    .slice(0, 120);
  return base || "document";
};

export async function createInbox(
  workspaceId: number,
  input: CreateInboxInput,
): Promise<CreateInboxResult> {
  const client = requireV3Database();
  const sha256 = createHash("sha256").update(input.buffer).digest("hex");
  const existing = await findInboxBySha(workspaceId, sha256);
  if (existing) return { document: existing, duplicate: true };

  const fileName = `${sha256.slice(0, 16)}-${safeName(input.originalName)}`;
  const storagePath = inboxFilePath(workspaceId, fileName);
  const storage = getStoragePort();
  await storage.put(workspaceId, storagePath, input.buffer, {
    contentType: input.mime.slice(0, 120),
  });

  const inserted = await inWorkspace(client, workspaceId, async (tx) => {
    const id = await tx.get<{ id: string }>(
      `INSERT INTO document_inbox
         (workspace_id, file_name, original_name, mime, size, sha256, kind, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
       ON CONFLICT (workspace_id, sha256) DO NOTHING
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
    if (!id) return null;
    return tx.get<Row>(`SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`, [
      workspaceId,
      id.id,
    ]);
  });

  if (!inserted) {
    const raced = await findInboxBySha(workspaceId, sha256);
    if (raced) {
      if (raced.fileName !== fileName) {
        await storage.delete(workspaceId, storagePath).catch(() => false);
      }
      return { document: raced, duplicate: true };
    }
    throw new Error("Unable to create the inbox document");
  }
  return { document: rowOf(inserted), duplicate: false };
}

export async function getInboxDetail(workspaceId: number, id: number): Promise<InboxDetail | null> {
  const row = await getInboxDocumentDetail(requireV3Database(), String(workspaceId), id);
  if (!row) return null;
  return {
    ...rowOf(row),
    extraction: row.extraction as DocumentExtraction | null,
    result: row.result,
  };
}

export async function readInboxFile(
  workspaceId: number,
  doc: Pick<InboxDocument, "fileName">,
): Promise<Buffer | null> {
  try {
    return await getStoragePort().get(workspaceId, inboxFilePath(workspaceId, doc.fileName));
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
  workspaceId: number,
  id: number,
  update: ExtractionUpdate,
): Promise<boolean> {
  return inWorkspace(requireV3Database(), workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE document_inbox
          SET status = $3, kind = COALESCE($4, kind), confidence = $5,
              extraction_json = $6::jsonb, error = $7, consent = COALESCE($8, consent),
              used_ai = COALESCE($9, used_ai),
              reviewed_at = CASE WHEN $3 = 'needs_review' THEN now() ELSE reviewed_at END
        WHERE workspace_id = $1 AND id = $2`,
      [
        workspaceId,
        id,
        update.status,
        update.kind ?? null,
        update.confidence ?? null,
        update.extraction ? JSON.stringify(update.extraction) : null,
        update.error ?? null,
        update.consent == null ? null : update.consent,
        update.usedAi == null ? null : update.usedAi,
      ],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

export async function setInboxKind(
  workspaceId: number,
  id: number,
  kind: DocumentKind,
): Promise<boolean> {
  return setInboxDocumentKind(requireV3Database(), String(workspaceId), id, kind);
}

export async function markInboxApplied(
  workspaceId: number,
  id: number,
  result: Record<string, unknown>,
): Promise<boolean> {
  return markInboxAppliedDocument(requireV3Database(), String(workspaceId), id, result);
}

/** Return an approved proposal to review after its records were undone. */
export async function reopenInbox(workspaceId: number, id: number): Promise<boolean> {
  return reopenInboxDocument(requireV3Database(), String(workspaceId), id);
}

export async function markInboxRejected(workspaceId: number, id: number): Promise<boolean> {
  return rejectInboxDocument(requireV3Database(), String(workspaceId), id);
}

export async function markInboxFailed(
  workspaceId: number,
  id: number,
  error: string,
): Promise<boolean> {
  return inWorkspace(requireV3Database(), workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE document_inbox SET status = 'failed', error = $3, reviewed_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, error.slice(0, 300)],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

export async function deleteInbox(workspaceId: number, id: number): Promise<boolean> {
  const client = requireV3Database();
  const fileName = await deleteInboxDocument(client, String(workspaceId), id);
  if (!fileName) return false;
  try {
    await getStoragePort().delete(workspaceId, inboxFilePath(workspaceId, fileName));
  } catch {
    // The row is gone; a leftover stored file is harmless.
  }
  return true;
}
