import { createHash } from "node:crypto";
import { withWorkspace, type SqlClient } from "./client";
import {
  EXPORT_DOCUMENT_TABLES,
  EXPORT_EXCLUDED_TABLES,
  exportWorkspaceData,
  previewWorkspaceExport,
  type WorkspaceExport,
} from "./data-transfer";
import { DomainError } from "./runtime/errors";

export const EXIT_BUNDLE_FORMAT = "penny-exit-v1";
const EXIT_BUNDLE_VERSION = 1;
export const MAX_ACTIVE_EXPORT_JOBS = 3;

export type ExportJobStatus = "queued" | "running" | "done" | "failed";

export interface ExitBundleManifest {
  format: typeof EXIT_BUNDLE_FORMAT;
  version: number;
  exportedAt: string;
  workspaceId: string;
  requestedBy: string | null;
  tables: Record<string, number>;
  totalRows: number;
  documents: number;
  excluded: string[];
  /** SHA-256 of JSON.stringify(data) so a restore can verify the payload by itself. */
  dataSha256: string;
}

export interface ExitBundle {
  format: typeof EXIT_BUNDLE_FORMAT;
  version: number;
  manifest: ExitBundleManifest;
  data: WorkspaceExport;
}

export interface ExportJob {
  id: number;
  workspaceId: string;
  requestedBy: string | null;
  status: ExportJobStatus;
  format: string;
  fileName: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  manifest: ExitBundleManifest | null;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export function sha256Hex(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * Builds the Exit bundle: every exported business table, a manifest with per-table counts, the
 * document tables count, what is intentionally excluded and the payload checksum. The file-level
 * checksum is computed by the caller over the serialized bundle.
 */
export async function buildExitBundle(
  client: SqlClient,
  workspaceId: string | number | bigint,
  actor: string | null = null,
): Promise<ExitBundle> {
  const data = await exportWorkspaceData(client, workspaceId, actor);
  const tables: Record<string, number> = {};
  for (const [table, rows] of Object.entries(data.tables)) tables[table] = rows.length;
  const documents = EXPORT_DOCUMENT_TABLES.reduce((sum, table) => sum + (tables[table] ?? 0), 0);
  const manifest: ExitBundleManifest = {
    format: EXIT_BUNDLE_FORMAT,
    version: EXIT_BUNDLE_VERSION,
    exportedAt: data.exportedAt,
    workspaceId: String(workspaceId),
    requestedBy: actor,
    tables,
    totalRows: Object.values(tables).reduce((sum, count) => sum + count, 0),
    documents,
    excluded: [...EXPORT_EXCLUDED_TABLES],
    dataSha256: sha256Hex(JSON.stringify(data)),
  };
  return { format: EXIT_BUNDLE_FORMAT, version: EXIT_BUNDLE_VERSION, manifest, data };
}

interface JobRow {
  id: string;
  workspace_id: string;
  requested_by: string | null;
  status: string;
  format: string;
  file_name: string | null;
  size_bytes: string | null;
  sha256: string | null;
  manifest: ExitBundleManifest | null;
  error: string | null;
  created_at: Date | string;
  started_at: Date | string | null;
  finished_at: Date | string | null;
}

const JOB_COLUMNS = `id::text AS id, workspace_id::text AS workspace_id, requested_by, status, format,
  file_name, size_bytes::text AS size_bytes, sha256, manifest, error, created_at, started_at, finished_at`;

const iso = (value: Date | string | null): string | null =>
  value === null ? null : value instanceof Date ? value.toISOString() : String(value);

function mapJob(row: JobRow): ExportJob {
  return {
    id: Number(row.id),
    workspaceId: row.workspace_id,
    requestedBy: row.requested_by,
    status: row.status as ExportJobStatus,
    format: row.format,
    fileName: row.file_name,
    sizeBytes: row.size_bytes === null ? null : Number(row.size_bytes),
    sha256: row.sha256,
    manifest: row.manifest,
    error: row.error,
    createdAt: iso(row.created_at) as string,
    startedAt: iso(row.started_at),
    finishedAt: iso(row.finished_at),
  };
}

async function audit(
  tx: SqlClient,
  workspaceId: string,
  actor: string,
  action: string,
  entityId: string,
  after: Record<string, unknown>,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, $2, $3, 'export_jobs', $4, '{}'::jsonb, $5::jsonb)`,
    [workspaceId, actor, action, entityId, JSON.stringify(after)],
  );
}

/** Queues a new Exit bundle job. At most three may be queued or running at once per workspace. */
export async function createExportJob(
  client: SqlClient,
  workspaceId: string | number | bigint,
  actor = "user",
): Promise<ExportJob> {
  const id = String(workspaceId);
  return withWorkspace(client, workspaceId, async (tx) => {
    const active = await tx.get<{ n: string }>(
      `SELECT count(*)::text AS n FROM export_jobs
        WHERE workspace_id = $1 AND status IN ('queued', 'running')`,
      [id],
    );
    if (Number(active?.n ?? 0) >= MAX_ACTIVE_EXPORT_JOBS)
      throw new DomainError("Another export bundle is already queued or running", "conflict", 409);
    const row = await tx.get<JobRow>(
      `INSERT INTO export_jobs (workspace_id, requested_by, format)
       VALUES ($1, $2, $3)
       RETURNING ${JOB_COLUMNS}`,
      [id, actor, EXIT_BUNDLE_FORMAT],
    );
    if (!row) throw new DomainError("Could not create the export job", "internal", 500);
    await audit(tx, id, actor, "data.export_requested", row.id, { format: row.format });
    return mapJob(row);
  });
}

export async function getExportJob(
  client: SqlClient,
  workspaceId: string | number | bigint,
  jobId: number,
): Promise<ExportJob | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<JobRow>(
      `SELECT ${JOB_COLUMNS} FROM export_jobs WHERE workspace_id = $1 AND id = $2`,
      [String(workspaceId), jobId],
    );
    return row ? mapJob(row) : null;
  });
}

export async function listExportJobs(
  client: SqlClient,
  workspaceId: string | number | bigint,
  limit = 20,
): Promise<ExportJob[]> {
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<JobRow>(
      `SELECT ${JOB_COLUMNS} FROM export_jobs
        WHERE workspace_id = $1 ORDER BY id DESC LIMIT $2`,
      [String(workspaceId), safeLimit],
    );
    return rows.map(mapJob);
  });
}

/** Moves a queued or retried job to running; null when it is already running or done. */
export async function markExportJobRunning(
  client: SqlClient,
  workspaceId: string | number | bigint,
  jobId: number,
): Promise<ExportJob | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<JobRow>(
      `UPDATE export_jobs
          SET status = 'running', started_at = COALESCE(started_at, now()), finished_at = NULL, error = NULL
        WHERE workspace_id = $1 AND id = $2 AND status IN ('queued', 'failed')
        RETURNING ${JOB_COLUMNS}`,
      [String(workspaceId), jobId],
    );
    return row ? mapJob(row) : null;
  });
}

export async function completeExportJob(
  client: SqlClient,
  workspaceId: string | number | bigint,
  jobId: number,
  result: {
    fileName: string;
    sizeBytes: number;
    sha256: string;
    manifest: ExitBundleManifest;
    actor?: string;
  },
): Promise<ExportJob | null> {
  const id = String(workspaceId);
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<JobRow>(
      `UPDATE export_jobs
          SET status = 'done', file_name = $3, size_bytes = $4, sha256 = $5,
              manifest = $6::jsonb, finished_at = now(), error = NULL
        WHERE workspace_id = $1 AND id = $2 AND status = 'running'
        RETURNING ${JOB_COLUMNS}`,
      [
        id,
        jobId,
        result.fileName,
        result.sizeBytes,
        result.sha256,
        JSON.stringify(result.manifest),
      ],
    );
    if (!row) return null;
    await audit(tx, id, result.actor ?? "system", "data.export_bundle", row.id, {
      fileName: result.fileName,
      sizeBytes: result.sizeBytes,
      sha256: result.sha256,
      totalRows: result.manifest.totalRows,
      documents: result.manifest.documents,
    });
    return mapJob(row);
  });
}

export async function failExportJob(
  client: SqlClient,
  workspaceId: string | number | bigint,
  jobId: number,
  error: string,
): Promise<ExportJob | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<JobRow>(
      `UPDATE export_jobs
          SET status = 'failed', error = $3, finished_at = now()
        WHERE workspace_id = $1 AND id = $2 AND status <> 'done'
        RETURNING ${JOB_COLUMNS}`,
      [String(workspaceId), jobId, error.slice(0, 500)],
    );
    return row ? mapJob(row) : null;
  });
}

/** Dry-run preview used by the data page: row counts, documents and what is excluded. */
export async function previewExitBundle(client: SqlClient, workspaceId: string | number | bigint) {
  return previewWorkspaceExport(client, workspaceId);
}
