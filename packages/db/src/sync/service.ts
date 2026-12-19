import {
  syncPushRequestSchema,
  type SyncChangeDto,
  type SyncConflictDto,
  type SyncConflictResolution,
  type SyncConflictResolutionResult,
  type SyncPushRequest,
  type SyncPushResponse,
} from "@penny/contracts";
import type { SqlClient } from "../client";
import { withWorkspace } from "../client";
import type { DevicePrincipal } from "./auth";
import { conflictReason, decideSyncConflict } from "./conflicts";

export class SyncError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "SyncError";
  }
}

export interface SyncPullResult {
  records: {
    seq: string;
    entityType: string;
    entityId: string;
    version: number;
    op: "upsert" | "delete";
    payload: Record<string, unknown> | null;
  }[];
  cursor: string;
  hasMore: boolean;
}

function assertDevice(principal: DevicePrincipal, deviceId: string): void {
  if (principal.deviceId !== deviceId) {
    throw new SyncError("The token belongs to another device", 403, "forbidden");
  }
  if (!principal.scopes.includes("sync:write")) {
    throw new SyncError("The device token lacks sync:write", 403, "forbidden");
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Serializes every sync_changes writer in a workspace until commit. `seq` is taken at INSERT but
 * becomes visible at COMMIT, so without this a puller could advance past a seq that commits later.
 */
async function lockWorkspaceSync(tx: SqlClient, workspaceId: string): Promise<void> {
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('sync:' || $1, 0))", [workspaceId]);
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

interface ConflictRow {
  id: string;
  device_id: string | null;
  entity_type: string;
  entity_id: string;
  base_version: string;
  server_version: string;
  op: "upsert" | "delete";
  payload: Record<string, unknown> | null;
  reason: string | null;
  status: "open" | "resolved" | "rejected";
  created_at: Date | string;
  resolved_at: Date | string | null;
}

function toConflictDto(row: ConflictRow): SyncConflictDto {
  return {
    id: row.id,
    deviceId: row.device_id,
    entityType: row.entity_type,
    entityId: row.entity_id,
    baseVersion: Number(row.base_version),
    serverVersion: Number(row.server_version),
    op: row.op,
    payload: row.payload,
    reason: row.reason ?? "money_version_changed",
    status: row.status,
    createdAt: iso(row.created_at),
    resolvedAt: row.resolved_at ? iso(row.resolved_at) : null,
  };
}

interface ExistingResult {
  seq: string;
  result: string;
  conflict_id: string | null;
}

export async function pushChanges(
  client: SqlClient,
  principal: DevicePrincipal,
  request: SyncPushRequest,
): Promise<SyncPushResponse> {
  const parsed = syncPushRequestSchema.safeParse(request);
  if (!parsed.success) {
    throw new SyncError(
      parsed.error.issues.map((issue) => issue.message).join("; "),
      400,
      "validation_failed",
    );
  }
  assertDevice(principal, parsed.data.deviceId);
  const workspaceId = principal.workspaceId;

  return withWorkspace(client, workspaceId, async (tx) => {
    const results: SyncPushResponse["results"] = [];
    for (const change of parsed.data.changes) validateSyncChange(change);
    await lockWorkspaceSync(tx, workspaceId);
    for (const change of parsed.data.changes) {
      const existing = await tx.get<ExistingResult>(
        `SELECT seq::text AS seq, result, conflict_id
           FROM sync_changes
          WHERE workspace_id = $1 AND idempotency_key = $2`,
        [workspaceId, change.idempotencyKey],
      );
      if (existing) {
        results.push({
          idempotencyKey: change.idempotencyKey,
          status: existing.result as "applied" | "review" | "rejected",
          seq: existing.seq,
          conflictId: existing.conflict_id ?? undefined,
        });
        continue;
      }

      const entity = await tx.get<{ version: string }>(
        `SELECT version::text AS version FROM sync_entities
          WHERE workspace_id = $1 AND entity_type = $2 AND entity_id = $3`,
        [workspaceId, change.entityType, change.entityId],
      );
      const serverVersion = entity ? Number(entity.version) : 0;
      const decision = decideSyncConflict({
        entityType: change.entityType,
        baseVersion: change.baseVersion,
        serverVersion,
      });

      if (decision === "apply") {
        const nextVersion = serverVersion + 1;
        await tx.query(
          `INSERT INTO sync_entities (workspace_id, entity_type, entity_id, version)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (workspace_id, entity_type, entity_id)
           DO UPDATE SET version = EXCLUDED.version, updated_at = now()`,
          [workspaceId, change.entityType, change.entityId, nextVersion],
        );
        const inserted = await tx.get<{ seq: string }>(
          `INSERT INTO sync_changes
             (workspace_id, device_id, entity_type, entity_id, base_version, version, op, payload, idempotency_key, result)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'applied')
           RETURNING seq::text AS seq`,
          [
            workspaceId,
            principal.deviceId,
            change.entityType,
            change.entityId,
            change.baseVersion,
            nextVersion,
            change.op,
            change.payload === null ? null : JSON.stringify(change.payload),
            change.idempotencyKey,
          ],
        );
        if (!inserted) throw new SyncError("Could not append the change", 500, "internal");
        results.push({
          idempotencyKey: change.idempotencyKey,
          status: "applied",
          seq: inserted.seq,
        });
        continue;
      }

      const conflict = await tx.get<{ id: string }>(
        `INSERT INTO sync_conflicts
           (workspace_id, device_id, entity_type, entity_id, base_version, server_version, op, payload, reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          workspaceId,
          principal.deviceId,
          change.entityType,
          change.entityId,
          change.baseVersion,
          serverVersion,
          change.op,
          change.payload === null ? null : JSON.stringify(change.payload),
          conflictReason({
            entityType: change.entityType,
            baseVersion: change.baseVersion,
            serverVersion,
          }),
        ],
      );
      if (!conflict) throw new SyncError("Could not record the conflict", 500, "internal");
      const inserted = await tx.get<{ seq: string }>(
        `INSERT INTO sync_changes
           (workspace_id, device_id, entity_type, entity_id, base_version, version, op, payload, idempotency_key, result, conflict_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'review', $10)
         RETURNING seq::text AS seq`,
        [
          workspaceId,
          principal.deviceId,
          change.entityType,
          change.entityId,
          change.baseVersion,
          serverVersion,
          change.op,
          change.payload === null ? null : JSON.stringify(change.payload),
          change.idempotencyKey,
          conflict.id,
        ],
      );
      if (!inserted) throw new SyncError("Could not append the conflict", 500, "internal");
      results.push({
        idempotencyKey: change.idempotencyKey,
        status: "review",
        seq: inserted.seq,
        conflictId: conflict.id,
      });
    }

    // `cursor` is the device's pull position, which a push never moves: its own seq would skip
    // other devices' changes committed below it. Each result already carries its own `seq`.
    const pulled = await tx.get<{ last_seq: string }>(
      `SELECT last_seq::text AS last_seq FROM sync_cursors
        WHERE workspace_id = $1 AND device_id = $2`,
      [workspaceId, principal.deviceId],
    );
    return { results, cursor: pulled?.last_seq ?? "0" };
  });
}

export async function pullChanges(
  client: SqlClient,
  principal: DevicePrincipal,
  cursor: string,
  limit = 200,
): Promise<SyncPullResult> {
  if (!principal.scopes.includes("sync:read")) {
    throw new SyncError("The device token lacks sync:read", 403, "forbidden");
  }
  const parsedCursor = /^\d+$/.test(cursor) ? cursor : "0";
  const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit)));
  return withWorkspace(client, principal.workspaceId, async (tx) => {
    const rows = await tx.all<{
      seq: string;
      entity_type: string;
      entity_id: string;
      version: string;
      op: "upsert" | "delete";
      payload: Record<string, unknown> | null;
    }>(
      `SELECT seq::text AS seq, entity_type, entity_id, version::text AS version, op, payload
         FROM sync_changes
        WHERE workspace_id = $1 AND seq > $2 AND result = 'applied'
        ORDER BY sync_changes.seq -- the bare name would sort by the text alias ("10" < "2")
        LIMIT $3`,
      [principal.workspaceId, parsedCursor, safeLimit + 1],
    );
    const hasMore = rows.length > safeLimit;
    const page = rows.slice(0, safeLimit);
    const next = page.length > 0 ? page[page.length - 1].seq : parsedCursor;
    if (page.length > 0) {
      await tx.query(
        `INSERT INTO sync_cursors (device_id, workspace_id, last_seq, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (device_id) DO UPDATE SET last_seq = EXCLUDED.last_seq, updated_at = now()`,
        [principal.deviceId, principal.workspaceId, next],
      );
    }
    return {
      records: page.map((row) => ({
        seq: row.seq,
        entityType: row.entity_type,
        entityId: row.entity_id,
        version: Number(row.version),
        op: row.op,
        payload: row.payload,
      })),
      cursor: next,
      hasMore,
    };
  });
}

/** Open conflicts for a workspace, used by the owner UI and the device API. */
export async function listWorkspaceConflicts(
  client: SqlClient,
  workspaceId: string,
): Promise<SyncConflictDto[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<ConflictRow>(
      `SELECT id, device_id, entity_type, entity_id, base_version::text AS base_version,
              server_version::text AS server_version, op, payload, reason, status,
              created_at, resolved_at
         FROM sync_conflicts
        WHERE workspace_id = $1 AND status = 'open'
        ORDER BY created_at DESC
        LIMIT 200`,
      [workspaceId],
    );
    return rows.map(toConflictDto);
  });
}

export async function listSyncConflicts(
  client: SqlClient,
  principal: DevicePrincipal,
): Promise<SyncConflictDto[]> {
  if (!principal.scopes.includes("sync:read")) {
    throw new SyncError("The device token lacks sync:read", 403, "forbidden");
  }
  return listWorkspaceConflicts(client, principal.workspaceId);
}

export type SyncConflictResolutionOutcome =
  { moved: true; serverVersion: number } | { moved: false; result: SyncConflictResolutionResult };

/**
 * Resolves one open conflict. `accept_local` writes the queued payload as the next server version
 * and appends an applied change so other devices pull it; `keep_server` rejects the queued change
 * and marks the original review row rejected. Both write an audit record. The check is versioned:
 * if the entity moved again after the conflict, the row is refreshed and the caller gets `moved`
 * instead of overwriting the newer value.
 */
export async function resolveSyncConflict(
  client: SqlClient,
  principal: DevicePrincipal,
  conflictId: string,
  resolution: SyncConflictResolution["resolution"],
): Promise<SyncConflictResolutionOutcome> {
  if (!principal.scopes.includes("sync:write")) {
    throw new SyncError("The device token lacks sync:write", 403, "forbidden");
  }
  return resolveWorkspaceConflict(
    client,
    principal.workspaceId,
    conflictId,
    resolution,
    `device:${principal.deviceId}`,
    principal.deviceId,
  );
}

/**
 * Owner-side resolution. It does not require a device token, so the local app can resolve a
 * conflict from any device in its workspace; `actor` records who decided.
 */
export async function resolveWorkspaceConflict(
  client: SqlClient,
  workspaceId: string,
  conflictId: string,
  resolution: SyncConflictResolution["resolution"],
  actor = "user",
  enforceDeviceId?: string,
): Promise<SyncConflictResolutionOutcome> {
  if (!UUID.test(conflictId)) {
    throw new SyncError("Invalid conflict id", 400, "bad_request");
  }

  return withWorkspace(client, workspaceId, async (tx) => {
    await lockWorkspaceSync(tx, workspaceId);
    const row = await tx.get<ConflictRow>(
      `SELECT id, device_id, entity_type, entity_id, base_version::text AS base_version,
              server_version::text AS server_version, op, payload, reason, status,
              created_at, resolved_at
         FROM sync_conflicts
        WHERE workspace_id = $1 AND id = $2
        FOR UPDATE`,
      [workspaceId, conflictId],
    );
    if (!row) throw new SyncError("Conflict not found", 404, "not_found");
    if (enforceDeviceId && row.device_id !== enforceDeviceId) {
      throw new SyncError("The conflict belongs to another device", 403, "forbidden");
    }

    if (row.status === "rejected") {
      return { moved: false, result: { conflictId, status: "rejected" } };
    }
    if (row.status === "resolved") {
      const applied = await tx.get<{ seq: string; version: string }>(
        `SELECT seq::text AS seq, version::text AS version
           FROM sync_changes
          WHERE workspace_id = $1 AND idempotency_key = $2`,
        [workspaceId, `resolve:${conflictId}`],
      );
      return {
        moved: false,
        result: {
          conflictId,
          status: "resolved",
          seq: applied?.seq,
          version: applied ? Number(applied.version) : undefined,
        },
      };
    }

    const entity = await tx.get<{ version: string }>(
      `SELECT version::text AS version FROM sync_entities
        WHERE workspace_id = $1 AND entity_type = $2 AND entity_id = $3
        FOR UPDATE`,
      [workspaceId, row.entity_type, row.entity_id],
    );
    const serverVersion = entity ? Number(entity.version) : 0;
    if (serverVersion > Number(row.server_version)) {
      await tx.query(
        `UPDATE sync_conflicts SET server_version = $3 WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, conflictId, serverVersion],
      );
      return { moved: true, serverVersion };
    }

    const before = JSON.stringify({
      status: "open",
      baseVersion: Number(row.base_version),
      serverVersion: Number(row.server_version),
      payload: row.payload,
    });

    if (resolution === "accept_local") {
      const nextVersion = serverVersion + 1;
      await tx.query(
        `INSERT INTO sync_entities (workspace_id, entity_type, entity_id, version)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (workspace_id, entity_type, entity_id)
         DO UPDATE SET version = EXCLUDED.version, updated_at = now()`,
        [workspaceId, row.entity_type, row.entity_id, nextVersion],
      );
      const inserted = await tx.get<{ seq: string }>(
        `INSERT INTO sync_changes
           (workspace_id, device_id, entity_type, entity_id, base_version, version, op, payload,
            idempotency_key, result)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'applied')
         RETURNING seq::text AS seq`,
        [
          workspaceId,
          row.device_id,
          row.entity_type,
          row.entity_id,
          serverVersion,
          nextVersion,
          row.op,
          row.payload === null ? null : JSON.stringify(row.payload),
          `resolve:${conflictId}`,
        ],
      );
      if (!inserted) throw new SyncError("Could not append the resolved change", 500, "internal");
      await tx.query(
        `UPDATE sync_conflicts SET status = 'resolved', resolved_at = now()
          WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, conflictId],
      );
      await tx.query(
        `INSERT INTO audit_log
           (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
         VALUES ($1, $2, 'sync.conflict.accept_local', $3, $4, $5, $6)`,
        [
          workspaceId,
          actor,
          row.entity_type,
          row.entity_id,
          before,
          JSON.stringify({ status: "resolved", version: nextVersion, seq: inserted.seq }),
        ],
      );
      return {
        moved: false,
        result: {
          conflictId,
          status: "resolved",
          seq: inserted.seq,
          version: nextVersion,
        },
      };
    }

    await tx.query(
      `UPDATE sync_conflicts SET status = 'rejected', resolved_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, conflictId],
    );
    await tx.query(
      `UPDATE sync_changes SET result = 'rejected'
        WHERE workspace_id = $1 AND conflict_id = $2`,
      [workspaceId, conflictId],
    );
    await tx.query(
      `INSERT INTO audit_log
         (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, $2, 'sync.conflict.keep_server', $3, $4, $5, $6)`,
      [
        workspaceId,
        actor,
        row.entity_type,
        row.entity_id,
        before,
        JSON.stringify({ status: "rejected" }),
      ],
    );
    return { moved: false, result: { conflictId, status: "rejected" } };
  });
}

export function validateSyncChange(change: SyncChangeDto): void {
  if (change.version <= change.baseVersion) {
    throw new SyncError("version must be greater than baseVersion", 400, "validation_failed");
  }
}
