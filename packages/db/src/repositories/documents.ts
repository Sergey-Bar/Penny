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
  id: string; fileName: string; originalName: string; mime: string; size: string;
  kind: string; status: string; confidence: string | null; error: string | null;
  createdAt: string; consent: boolean; usedAi: boolean;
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
  const limit = Math.min(500, Math.max(1, options.limit ?? 100));
  const offset = Math.max(0, Math.trunc(options.offset ?? 0));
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
    const row = await tx.get<Row>(`SELECT ${COLS} FROM document_inbox WHERE workspace_id = $1 AND id = $2`, [
      workspaceId,
      id,
    ]);
    return row ? rowOf(row) : null;
  });
}

export async function listVaultDocuments(
  client: SqlClient,
  workspaceId: string,
): Promise<{ id: number; name: string; category: string; mime: string; size: number; createdAt: string }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ id: string; name: string; category: string; mime: string; size: string; createdAt: string }>(
      `SELECT id::text AS id, name, category, mime, size::text AS size,
              to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt"
         FROM vault_documents WHERE workspace_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC, id DESC`,
      [workspaceId],
    );
    return rows.map((r) => ({ ...r, id: toNumber(r.id), size: toNumber(r.size) }));
  });
}
