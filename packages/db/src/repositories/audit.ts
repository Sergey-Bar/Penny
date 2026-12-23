import { withWorkspace, type SqlClient } from "../client";
import { DomainError } from "../runtime/errors";

export interface AuditEntry {
  id: number;
  actor: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
  before: unknown;
  after: unknown;
}

export interface AuditPage {
  entries: AuditEntry[];
  /** Pass as `before` to load the next (older) page; null when there is no more. */
  nextBefore: number | null;
}

export interface AuditQuery {
  before?: number;
  limit?: number;
  /** Action prefix, e.g. `data` or `mcp.`; letters, digits, `_`, `.`, `-`, `:` only. */
  actionPrefix?: string;
}

export const AUDIT_ACTION_PREFIX = /^[A-Za-z0-9_.:-]{1,60}$/;

interface AuditRow {
  id: string;
  actor: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_json: unknown;
  after_json: unknown;
  created_at: Date | string;
}

const iso = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : String(value);

/**
 * Workspace audit history, newest first, paginated by id. Admin-only at the route layer; the
 * repository still runs inside the workspace transaction so RLS and workspace_id both apply.
 */
export async function listWorkspaceAudit(
  client: SqlClient,
  workspaceId: string | number | bigint,
  query: AuditQuery = {},
): Promise<AuditPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 50)));
  const before =
    query.before && Number.isInteger(query.before) && query.before > 0 ? query.before : null;
  const prefix = query.actionPrefix?.trim() ?? "";
  if (prefix && !AUDIT_ACTION_PREFIX.test(prefix))
    throw new DomainError("action must be a short action prefix", "validation", 400);

  return withWorkspace(client, workspaceId, async (tx) => {
    const params: (string | number)[] = [String(workspaceId), limit + 1];
    let sql = `SELECT id::text AS id, actor, action, entity_type, entity_id,
                 before_json, after_json, created_at
               FROM audit_log
               WHERE workspace_id = $1`;
    if (before !== null) {
      params.push(before);
      sql += ` AND id < $${params.length}`;
    }
    if (prefix) {
      params.push(`${prefix}%`);
      sql += ` AND action LIKE $${params.length}`;
    }
    sql += " ORDER BY id DESC LIMIT $2";
    const rows = await tx.all<AuditRow>(sql, params);
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).map((row) => ({
      id: Number(row.id),
      actor: row.actor,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      createdAt: iso(row.created_at),
      before: row.before_json,
      after: row.after_json,
    }));
    return {
      entries: page,
      nextBefore: hasMore && page.length > 0 ? page[page.length - 1]!.id : null,
    };
  });
}
