// Document inbox, extraction, matching, application and vault storage repository.

import { withWorkspace, type SqlClient } from "../client";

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

export async function listVaultDocuments(
  client: SqlClient,
  workspaceId: string,
): Promise<
  { id: number; name: string; category: string; mime: string; size: number; createdAt: string }[]
> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      name: string;
      category: string;
      mime: string;
      size: string;
      createdAt: string;
    }>(
      `SELECT id::text AS id, name, category, mime, size::text AS size,
              to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt"
         FROM vault_documents WHERE workspace_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC, id DESC`,
      [workspaceId],
    );
    return rows.map((r) => ({ ...r, id: toNumber(r.id), size: toNumber(r.size) }));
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
