import crypto from "node:crypto";
import { withWorkspaceTransaction } from "../runtime/transaction";
import type { SqlClient } from "../runtime/types";

export interface OutboxEvent {
  id: string;
  eventId: string;
  workspaceId: string;
  topic: string;
  payload: Record<string, unknown>;
  attempts: number;
}

export interface EnqueueOutboxInput {
  workspaceId: string | number | bigint;
  topic: string;
  payload: Record<string, unknown>;
  availableAt?: Date;
}

/**
 * Writes a side-effect event in the caller's business transaction. If the transaction rolls back
 * the event disappears with it; if it commits a dispatcher will deliver it at least once and the
 * handler deduplicates by event_id.
 */
export async function enqueueOutboxEvent(
  tx: SqlClient,
  input: EnqueueOutboxInput,
): Promise<{ id: string; eventId: string }> {
  const row = await tx.get<{ id: string; event_id: string }>(
    `INSERT INTO outbox_events (workspace_id, topic, payload, available_at)
     VALUES ($1, $2, $3::jsonb, COALESCE($4, now()))
     RETURNING id::text AS id, event_id::text AS event_id`,
    [
      String(input.workspaceId),
      input.topic,
      JSON.stringify(input.payload),
      input.availableAt ?? null,
    ],
  );
  if (!row) throw new Error("[outbox] could not enqueue the event");
  return { id: row.id, eventId: row.event_id };
}

interface OutboxRow {
  id: string;
  event_id: string;
  workspace_id: string;
  topic: string;
  payload: Record<string, unknown>;
  attempts: number;
}

export interface DispatchOptions {
  limit?: number;
  maxAttempts?: number;
  leaseSeconds?: number;
  baseDelaySeconds?: number;
  maxDelaySeconds?: number;
  owner?: string;
}

export interface DispatchReport {
  claimed: number;
  processed: number;
  retried: number;
  dead: number;
}

/**
 * Claims eligible outbox rows one workspace at a time (RLS needs a workspace context) with
 * `FOR UPDATE SKIP LOCKED`, runs the handler, then records success, retry with exponential backoff
 * or the dead-letter state. Another dispatcher can run concurrently without double-claiming a row.
 */
export async function dispatchOutbox(
  client: SqlClient,
  handler: (event: OutboxEvent) => Promise<void>,
  options: DispatchOptions = {},
): Promise<DispatchReport> {
  const limit = Math.max(1, options.limit ?? 25);
  const maxAttempts = Math.max(1, options.maxAttempts ?? 5);
  const leaseSeconds = Math.max(1, options.leaseSeconds ?? 60);
  const owner = options.owner ?? `dispatcher-${crypto.randomUUID().slice(0, 8)}`;
  const workspaces = await client.all<{ id: string }>(
    "SELECT id::text AS id FROM workspaces ORDER BY id",
  );
  const report: DispatchReport = { claimed: 0, processed: 0, retried: 0, dead: 0 };

  for (const workspace of workspaces) {
    const workspaceId = workspace.id;
    const claimed = await withWorkspaceTransaction(
      client,
      { workspaceId, actor: "system", principalType: "system" },
      async (tx) => {
        const rows = await tx.all<OutboxRow>(
          `WITH claimed AS (
             SELECT id FROM outbox_events
              WHERE workspace_id = $1
                AND processed_at IS NULL AND dead_at IS NULL
                AND available_at <= now()
                AND (leased_until IS NULL OR leased_until < now())
              ORDER BY available_at, id
              LIMIT $2
              FOR UPDATE SKIP LOCKED
           )
           UPDATE outbox_events e
              SET leased_until = now() + ($3 * interval '1 second'),
                  lease_owner = $4,
                  attempts = e.attempts + 1
             FROM claimed c
            WHERE e.id = c.id
           RETURNING e.id::text AS id, e.event_id::text AS event_id,
                     e.workspace_id::text AS workspace_id, e.topic, e.payload, e.attempts`,
          [workspaceId, limit, leaseSeconds, owner],
        );
        return rows;
      },
    );
    report.claimed += claimed.length;

    for (const row of claimed) {
      const event: OutboxEvent = {
        id: row.id,
        eventId: row.event_id,
        workspaceId: row.workspace_id,
        topic: row.topic,
        payload: row.payload ?? {},
        attempts: row.attempts,
      };
      let error: unknown = null;
      try {
        await handler(event);
      } catch (caught) {
        error = caught;
      }
      await withWorkspaceTransaction(
        client,
        { workspaceId, actor: "system", principalType: "system" },
        async (tx) => {
          if (!error) {
            await tx.query(
              `UPDATE outbox_events
                  SET processed_at = now(), leased_until = NULL, lease_owner = NULL, last_error = NULL
                WHERE id = $1`,
              [row.id],
            );
            return;
          }
          const message = error instanceof Error ? error.message.slice(0, 500) : "handler failed";
          if (row.attempts >= maxAttempts) {
            await tx.query(
              `UPDATE outbox_events
                  SET dead_at = now(), leased_until = NULL, lease_owner = NULL, last_error = $2
                WHERE id = $1`,
              [row.id, message],
            );
            report.dead += 1;
            return;
          }
          const base = options.baseDelaySeconds ?? 5;
          const max = options.maxDelaySeconds ?? 300;
          const delay = Math.min(max, base * 2 ** Math.max(0, row.attempts - 1));
          await tx.query(
            `UPDATE outbox_events
                SET available_at = now() + ($2 * interval '1 second'),
                    leased_until = NULL, lease_owner = NULL, last_error = $3
              WHERE id = $1`,
            [row.id, delay, message],
          );
          report.retried += 1;
        },
      );
      if (!error) report.processed += 1;
    }
  }
  return report;
}

/** Returns queue depth, oldest pending age, dead letters and recent failures for readiness/metrics. */
export async function outboxStats(
  client: SqlClient,
  workspaceId?: string | number | bigint,
): Promise<{
  pending: number;
  dead: number;
  oldestPendingSeconds: number | null;
}> {
  const one = async (tx: SqlClient) => {
    const row = await tx.get<{
      pending: string;
      dead: string;
      oldest: string | null;
    }>(
      `SELECT
         count(*) FILTER (WHERE processed_at IS NULL AND dead_at IS NULL)::text AS pending,
         count(*) FILTER (WHERE dead_at IS NOT NULL)::text AS dead,
         EXTRACT(EPOCH FROM (now() - min(created_at) FILTER (WHERE processed_at IS NULL AND dead_at IS NULL)))::text AS oldest
         FROM outbox_events`,
    );
    return {
      pending: Number(row?.pending ?? 0),
      dead: Number(row?.dead ?? 0),
      oldestPendingSeconds:
        row?.oldest === null || row?.oldest === undefined ? null : Math.round(Number(row.oldest)),
    };
  };
  if (workspaceId !== undefined) {
    return withWorkspaceTransaction(
      client,
      { workspaceId, actor: "system", principalType: "system" },
      one,
    );
  }
  // outbox_events is workspace-isolated under RLS; an aggregate for readiness/metrics must read
  // each workspace in its context instead of silently returning zero rows under the app role.
  const workspaces = await client.all<{ id: string }>(
    "SELECT id::text AS id FROM workspaces ORDER BY id",
  );
  let pending = 0;
  let dead = 0;
  let oldestPendingSeconds: number | null = null;
  for (const workspace of workspaces) {
    const stats = await withWorkspaceTransaction(
      client,
      { workspaceId: workspace.id, actor: "system", principalType: "system" },
      one,
    );
    pending += stats.pending;
    dead += stats.dead;
    if (
      stats.oldestPendingSeconds !== null &&
      (oldestPendingSeconds === null || stats.oldestPendingSeconds > oldestPendingSeconds)
    ) {
      oldestPendingSeconds = stats.oldestPendingSeconds;
    }
  }
  return { pending, dead, oldestPendingSeconds };
}
