import {
  syncPushRequestSchema,
  type SyncChangeDto,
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
    let cursor = "0";
    for (const change of parsed.data.changes) {
      validateSyncChange(change);
      await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
        `${workspaceId}:${change.entityType}:${change.entityId}`,
      ]);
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
        cursor = existing.seq;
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
        cursor = inserted.seq;
        continue;
      }

      const conflict = await tx.get<{ id: string }>(
        `INSERT INTO sync_conflicts
           (workspace_id, device_id, entity_type, entity_id, base_version, server_version, payload, reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          workspaceId,
          principal.deviceId,
          change.entityType,
          change.entityId,
          change.baseVersion,
          serverVersion,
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
      cursor = inserted.seq;
    }

    await tx.query(
      `INSERT INTO sync_cursors (device_id, workspace_id, last_seq, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (device_id) DO UPDATE SET last_seq = EXCLUDED.last_seq, updated_at = now()`,
      [principal.deviceId, workspaceId, cursor],
    );
    return { results, cursor };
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
        WHERE workspace_id = $1 AND seq > $2
        ORDER BY seq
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

export function validateSyncChange(change: SyncChangeDto): void {
  if (change.version <= change.baseVersion) {
    throw new SyncError("version must be greater than baseVersion", 400, "validation_failed");
  }
}
