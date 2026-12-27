// Platform workspaces, export/wipe, jobs, diagnostics and legacy support repository.
import { withWorkspace, type SqlClient } from "../client";
import { ensureWorkspace } from "./core";

export interface WorkspaceRecord {
  id: number;
  name: string;
  slug: string;
  avatarEmoji: string | null;
  avatarColor: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

interface WorkspaceRow {
  id: string;
  name: string;
  slug: string;
  avatar_emoji: string | null;
  avatar_color: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

const WORKSPACE_SELECT = `SELECT id::text AS id, name, slug, avatar_emoji, avatar_color, is_demo,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS created_at,
  to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS updated_at
  FROM workspaces`;

function workspaceOf(row: WorkspaceRow): WorkspaceRecord {
  return {
    id: toNumber(row.id),
    name: row.name,
    slug: row.slug,
    avatarEmoji: row.avatar_emoji,
    avatarColor: row.avatar_color,
    isDemo: row.is_demo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listWorkspaces(client: SqlClient): Promise<WorkspaceRecord[]> {
  const rows = await client.all<WorkspaceRow>(`${WORKSPACE_SELECT} ORDER BY id`);
  return rows.map(workspaceOf);
}

export async function getWorkspace(client: SqlClient, id: string): Promise<WorkspaceRecord | null> {
  const row = await client.get<WorkspaceRow>(`${WORKSPACE_SELECT} WHERE id = $1`, [id]);
  return row ? workspaceOf(row) : null;
}

function slugify(name: string): string {
  let slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40);
  while (slug.startsWith("-")) slug = slug.slice(1);
  while (slug.endsWith("-")) slug = slug.slice(0, -1);
  return slug || "workspace";
}

async function uniqueSlug(client: SqlClient, base: string): Promise<string> {
  let candidate = base;
  let n = 2;
  for (;;) {
    const existing = await client.get<{ id: string }>(
      "SELECT id::text AS id FROM workspaces WHERE slug = $1",
      [candidate],
    );
    if (!existing) return candidate;
    candidate = `${base}-${n++}`;
  }
}

export async function createWorkspaceRecord(
  client: SqlClient,
  input: { name: string; avatarEmoji?: string | null; avatarColor?: string | null },
): Promise<WorkspaceRecord> {
  const trimmed = input.name.trim();
  if (!trimmed) throw new Error("Workspace name is required");
  if (trimmed.length > 60) throw new Error("Workspace name too long");
  const slug = await uniqueSlug(client, slugify(trimmed));
  const boot = await ensureWorkspace(client, { name: trimmed, slug });
  await client.query(`UPDATE workspaces SET avatar_emoji = $2, avatar_color = $3 WHERE id = $1`, [
    boot.workspaceId,
    input.avatarEmoji === undefined ? null : input.avatarEmoji,
    input.avatarColor === undefined ? null : input.avatarColor,
  ]);
  const row = await getWorkspace(client, boot.workspaceId);
  if (!row) throw new Error("Workspace creation failed");
  return row;
}

export async function updateWorkspaceRecord(
  client: SqlClient,
  id: string,
  input: { name: string; avatarEmoji?: string | null; avatarColor?: string | null },
): Promise<WorkspaceRecord> {
  const trimmed = input.name.trim();
  if (!trimmed) throw new Error("Workspace name is required");
  if (trimmed.length > 60) throw new Error("Workspace name too long");
  const existing = await getWorkspace(client, id);
  if (!existing) throw new Error("Workspace not found");
  if (existing.isDemo) throw new Error("The demo workspace cannot be renamed");
  return withWorkspace(client, id, async (tx) => {
    const slug =
      trimmed.toLowerCase() !== existing.name.toLowerCase()
        ? await uniqueSlugTx(tx, slugify(trimmed))
        : existing.slug;
    await tx.query(
      `UPDATE workspaces SET name = $2, slug = $3, updated_at = now(),
         avatar_emoji = CASE WHEN $4::boolean THEN $5 ELSE avatar_emoji END,
         avatar_color = CASE WHEN $6::boolean THEN $7 ELSE avatar_color END
       WHERE id = $1`,
      [
        id,
        trimmed,
        slug,
        input.avatarEmoji !== undefined,
        input.avatarEmoji ?? null,
        input.avatarColor !== undefined,
        input.avatarColor ?? null,
      ],
    );
    await audit(tx, id, "workspace.update", "workspace", id, existing, {
      name: trimmed,
      slug,
    });
    const row = await tx.get<WorkspaceRow>(`${WORKSPACE_SELECT} WHERE id = $1`, [id]);
    if (!row) throw new Error("Workspace update failed");
    return workspaceOf(row);
  });
}

async function uniqueSlugTx(tx: SqlClient, base: string): Promise<string> {
  let candidate = base;
  let n = 2;
  for (;;) {
    const existing = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM workspaces WHERE slug = $1",
      [candidate],
    );
    if (!existing) return candidate;
    candidate = `${base}-${n++}`;
  }
}

function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
) {
  return tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, $3, $4, $5, $6)`,
    [
      workspaceId,
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

export async function deleteWorkspaceRecord(client: SqlClient, id: string): Promise<void> {
  const existing = await getWorkspace(client, id);
  if (existing?.isDemo) throw new Error("The demo workspace cannot be deleted here");
  const count = await client.get<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM workspaces WHERE NOT is_demo",
  );
  if (toNumber(count?.count) <= 1) throw new Error("Cannot delete the only workspace");
  await client.query("DELETE FROM workspaces WHERE id = $1", [id]);
}

export async function readSetting(
  client: SqlClient,
  workspaceId: string,
  key: string,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = $2",
      [workspaceId, key],
    );
    return row?.value ?? null;
  });
}

export async function writeSetting(
  client: SqlClient,
  workspaceId: string,
  key: string,
  value: string,
  action: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = $2",
      [workspaceId, key],
    );
    await tx.query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [workspaceId, key, value],
    );
    await audit(tx, workspaceId, action, "setting", key, before?.value ?? null, value);
  });
}

export async function getLegacyNotes(
  client: SqlClient,
  workspaceId: string,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ data: string }>(
      "SELECT data FROM legacy_notes WHERE workspace_id = $1",
      [workspaceId],
    );
    return row?.data ?? null;
  });
}

export async function saveLegacyNotes(
  client: SqlClient,
  workspaceId: string,
  data: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ data: string }>(
      "SELECT data FROM legacy_notes WHERE workspace_id = $1",
      [workspaceId],
    );
    await tx.query(
      `INSERT INTO legacy_notes (workspace_id, data) VALUES ($1, $2)
       ON CONFLICT (workspace_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [workspaceId, data],
    );
    await audit(
      tx,
      workspaceId,
      "legacy.notes.update",
      "legacy",
      "notes",
      before?.data ?? null,
      data,
    );
  });
}

const TIMESTAMP_UTC = (column: string): string =>
  `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;

/* ------------------------------------------------------------------ */
/* Audit log                                                          */
/* ------------------------------------------------------------------ */

export interface AuditLogInsert {
  workspaceId?: number | string | null;
  actor: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  requestId?: string | null;
  beforeJson?: string | null;
  afterJson?: string | null;
  amountCents?: number | null;
}

/**
 * Appends one audit row. A workspace row runs inside a transaction with the RLS workspace set;
 * a global row (no workspace) is inserted directly. The caller's actor string is preserved.
 */
export async function insertAuditLog(client: SqlClient, input: AuditLogInsert): Promise<void> {
  const params = [
    input.workspaceId == null ? null : String(input.workspaceId),
    input.actor,
    input.action,
    input.entityType,
    input.entityId ?? null,
    input.requestId ?? null,
    input.beforeJson ?? null,
    input.afterJson ?? null,
    input.amountCents ?? null,
  ];
  const sql = `INSERT INTO audit_log
      (workspace_id, actor, action, entity_type, entity_id, request_id, before_json, after_json, amount_cents)
    VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9)`;
  if (input.workspaceId == null) {
    await client.query(sql, params);
    return;
  }
  await client.transaction(async (tx) => {
    await tx.query("SELECT set_config('app.current_workspace', $1, true)", [
      String(input.workspaceId),
    ]);
    await tx.query(sql, params);
  });
}

/* ------------------------------------------------------------------ */
/* Webhooks                                                           */
/* ------------------------------------------------------------------ */

export interface WebhookEndpointRecord {
  id: number;
  url: string;
  secret: string;
  eventsJson: string;
  active: boolean;
  createdAt: string;
}

export async function listWebhookEndpointRecords(
  client: SqlClient,
  workspaceId: number | string,
): Promise<WebhookEndpointRecord[]> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const rows = await tx.all<{
      id: string;
      url: string;
      secret: string;
      eventsJson: string;
      active: boolean;
      createdAt: string;
    }>(
      `SELECT id::text AS id, url, secret, events_json::text AS "eventsJson", active,
              ${TIMESTAMP_UTC("created_at")} AS "createdAt"
         FROM webhook_endpoints WHERE workspace_id = $1 ORDER BY id DESC`,
      [workspace],
    );
    return rows.map((row) => ({ ...row, id: toNumber(row.id) }));
  });
}

export async function createWebhookEndpointRecord(
  client: SqlClient,
  workspaceId: number | string,
  input: { url: string; secret: string; eventsJson: string },
): Promise<number> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO webhook_endpoints (workspace_id, url, secret, events_json)
       VALUES ($1, $2, $3, $4::jsonb)
       RETURNING id::text AS id`,
      [workspace, input.url, input.secret, input.eventsJson],
    );
    if (!row) throw new Error("Webhook endpoint creation failed");
    return toNumber(row.id);
  });
}

export async function deleteWebhookEndpointRecord(
  client: SqlClient,
  workspaceId: number | string,
  id: number | string,
): Promise<boolean> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const result = await tx.query(
      "DELETE FROM webhook_endpoints WHERE id = $1 AND workspace_id = $2",
      [String(id), workspace],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

export async function enqueueWebhookDeliveries(
  client: SqlClient,
  workspaceId: number | string,
  event: string,
  payloadJson: string,
): Promise<number[]> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const endpoints = await tx.all<{ id: string }>(
      `SELECT id::text AS id FROM webhook_endpoints
        WHERE workspace_id = $1 AND active = true
          AND events_json @> to_jsonb($2::text)
        ORDER BY id DESC`,
      [workspace, event],
    );
    const ids: number[] = [];
    for (const endpoint of endpoints) {
      const row = await tx.get<{ id: string }>(
        `INSERT INTO webhook_deliveries (workspace_id, endpoint_id, event, payload_json)
         VALUES ($1, $2, $3, $4)
         RETURNING id::text AS id`,
        [workspace, endpoint.id, event, payloadJson],
      );
      if (row) ids.push(toNumber(row.id));
    }
    return ids;
  });
}

export interface WebhookDeliveryRecord {
  id: number;
  endpointId: number;
  event: string;
  status: "pending" | "delivered" | "dead";
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
}

export async function listWebhookDeliveryRecords(
  client: SqlClient,
  workspaceId: number | string,
  limit = 100,
): Promise<WebhookDeliveryRecord[]> {
  const workspace = String(workspaceId);
  const bounded = Math.max(1, Math.min(500, limit));
  return withWorkspace(client, workspace, async (tx) => {
    const rows = await tx.all<{
      id: string;
      endpointId: string;
      event: string;
      status: "pending" | "delivered" | "dead";
      attempts: number;
      nextAttemptAt: string;
      lastError: string | null;
    }>(
      `SELECT id::text AS id, endpoint_id::text AS "endpointId", event, status, attempts,
              ${TIMESTAMP_UTC("next_attempt_at")} AS "nextAttemptAt",
              last_error AS "lastError"
         FROM webhook_deliveries WHERE workspace_id = $1 ORDER BY id DESC LIMIT $2`,
      [workspace, bounded],
    );
    return rows.map((row) => ({
      ...row,
      id: toNumber(row.id),
      endpointId: toNumber(row.endpointId),
      attempts: Number(row.attempts ?? 0),
    }));
  });
}

export async function getPendingWebhookDeliveryAttempts(
  client: SqlClient,
  workspaceId: number | string,
  deliveryId: number | string,
): Promise<number | null> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const row = await tx.get<{ attempts: number }>(
      `SELECT attempts FROM webhook_deliveries
        WHERE id = $1 AND workspace_id = $2 AND status = 'pending'`,
      [String(deliveryId), workspace],
    );
    return row ? Number(row.attempts ?? 0) : null;
  });
}

export async function markWebhookDeliveryDelivered(
  client: SqlClient,
  workspaceId: number | string,
  deliveryId: number | string,
  attempts: number,
): Promise<void> {
  const workspace = String(workspaceId);
  await withWorkspace(client, workspace, async (tx) => {
    await tx.query(
      `UPDATE webhook_deliveries
          SET status = 'delivered', attempts = $3, delivered_at = now()
        WHERE id = $1 AND workspace_id = $2`,
      [String(deliveryId), workspace, attempts],
    );
  });
}

export async function failWebhookDelivery(
  client: SqlClient,
  workspaceId: number | string,
  deliveryId: number | string,
  input: {
    attempts: number;
    status: "pending" | "dead";
    nextAttemptAt: string | null;
    lastError: string;
  },
): Promise<void> {
  const workspace = String(workspaceId);
  await withWorkspace(client, workspace, async (tx) => {
    await tx.query(
      `UPDATE webhook_deliveries
          SET attempts = $3, status = $4,
              next_attempt_at = COALESCE($5::timestamptz, next_attempt_at),
              last_error = $6
        WHERE id = $1 AND workspace_id = $2`,
      [
        String(deliveryId),
        workspace,
        input.attempts,
        input.status,
        input.nextAttemptAt,
        input.lastError,
      ],
    );
  });
}

export interface DueWebhookDeliveryRecord {
  id: number;
  event: string;
  payloadJson: string;
  url: string;
  secret: string;
}

export async function listDueWebhookDeliveries(
  client: SqlClient,
  workspaceId: number | string,
  nowIso: string,
): Promise<DueWebhookDeliveryRecord[]> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const rows = await tx.all<{
      id: string;
      event: string;
      payloadJson: string;
      url: string;
      secret: string;
    }>(
      `SELECT d.id::text AS id, d.event, d.payload_json AS "payloadJson", e.url, e.secret
         FROM webhook_deliveries d
         JOIN webhook_endpoints e ON e.id = d.endpoint_id AND e.workspace_id = d.workspace_id
        WHERE d.workspace_id = $1 AND d.status = 'pending'
          AND d.next_attempt_at <= $2::timestamptz
        ORDER BY d.id LIMIT 50`,
      [workspace, nowIso],
    );
    return rows.map((row) => ({ ...row, id: toNumber(row.id) }));
  });
}

/* ------------------------------------------------------------------ */
/* Watch-only wallets                                                 */
/* ------------------------------------------------------------------ */

export interface WatchOnlyWalletRow {
  id: number;
  label: string;
  network: string;
  address: string;
  balance: number | null;
  price_usd: number | null;
  value_usd: number | null;
  cached_at: string | null;
  created_at: string;
}

const WATCH_WALLET_SELECT = `SELECT id::text AS id, label, network, address, balance, price_usd,
  value_usd, ${TIMESTAMP_UTC("cached_at")} AS cached_at, ${TIMESTAMP_UTC("created_at")} AS created_at
  FROM watch_only_wallets`;

function watchWalletOf(row: Omit<WatchOnlyWalletRow, "id"> & { id: string }): WatchOnlyWalletRow {
  return {
    ...row,
    id: toNumber(row.id),
    balance: row.balance == null ? null : toNumber(row.balance),
    price_usd: row.price_usd == null ? null : toNumber(row.price_usd),
    value_usd: row.value_usd == null ? null : toNumber(row.value_usd),
  };
}

export async function listWatchOnlyWalletRows(
  client: SqlClient,
  workspaceId: number | string,
): Promise<WatchOnlyWalletRow[]> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const rows = await tx.all<Omit<WatchOnlyWalletRow, "id"> & { id: string }>(
      `${WATCH_WALLET_SELECT} WHERE workspace_id = $1 ORDER BY lower(label), id`,
      [workspace],
    );
    return rows.map(watchWalletOf);
  });
}

export async function getWatchOnlyWalletRow(
  client: SqlClient,
  workspaceId: number | string,
  id: number | string,
): Promise<WatchOnlyWalletRow | null> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const row = await tx.get<Omit<WatchOnlyWalletRow, "id"> & { id: string }>(
      `${WATCH_WALLET_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspace, String(id)],
    );
    return row ? watchWalletOf(row) : null;
  });
}

export async function upsertWatchOnlyWallet(
  client: SqlClient,
  workspaceId: number | string,
  input: { label: string; network: string; address: string },
): Promise<WatchOnlyWalletRow> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const saved = await tx.get<{ id: string }>(
      `INSERT INTO watch_only_wallets (workspace_id, label, network, address)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (workspace_id, network, address) DO UPDATE SET label = EXCLUDED.label
       RETURNING id::text AS id`,
      [workspace, input.label, input.network, input.address],
    );
    if (!saved) throw new Error("Wallet save failed");
    const row = await tx.get<Omit<WatchOnlyWalletRow, "id"> & { id: string }>(
      `${WATCH_WALLET_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspace, saved.id],
    );
    if (!row) throw new Error("Wallet save failed");
    return watchWalletOf(row);
  });
}

export async function deleteWatchOnlyWalletRow(
  client: SqlClient,
  workspaceId: number | string,
  id: number | string,
): Promise<boolean> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const result = await tx.query(
      "DELETE FROM watch_only_wallets WHERE id = $1 AND workspace_id = $2",
      [String(id), workspace],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

export async function updateWatchOnlyWalletSnapshot(
  client: SqlClient,
  workspaceId: number | string,
  id: number | string,
  value: { balance: number | null; priceUsd: number | null; valueUsd: number | null },
): Promise<WatchOnlyWalletRow | null> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    await tx.query(
      `UPDATE watch_only_wallets
          SET balance = $3, price_usd = $4, value_usd = $5, cached_at = now()
        WHERE id = $1 AND workspace_id = $2`,
      [String(id), workspace, value.balance, value.priceUsd, value.valueUsd],
    );
    const row = await tx.get<Omit<WatchOnlyWalletRow, "id"> & { id: string }>(
      `${WATCH_WALLET_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspace, String(id)],
    );
    return row ? watchWalletOf(row) : null;
  });
}

/* ------------------------------------------------------------------ */
/* Legacy idempotency keys (workspace + key, default actor/route)     */
/* ------------------------------------------------------------------ */

export interface LegacyIdempotencyRow {
  key: string;
  method: string;
  path: string;
  request_hash: string;
  status: "in_progress" | "completed";
  response_status: number | null;
  response_json: string | null;
  created_at: string;
}

const LEGACY_IDEMPOTENCY_SCOPE = "workspace_id = $1 AND actor_key = 'user' AND route = ''";

export async function getLegacyIdempotencyRow(
  client: SqlClient,
  workspaceId: number | string,
  key: string,
): Promise<LegacyIdempotencyRow | null> {
  const workspace = String(workspaceId);
  return withWorkspace(client, workspace, async (tx) => {
    const row = await tx.get<LegacyIdempotencyRow>(
      `SELECT key, method, path, request_hash, status, response_status,
              CASE WHEN response_json IS NULL THEN NULL
                   WHEN jsonb_typeof(response_json) = 'string' THEN response_json #>> '{}'
                   ELSE response_json::text END AS response_json,
              ${TIMESTAMP_UTC("created_at")} AS created_at
         FROM idempotency_keys
        WHERE ${LEGACY_IDEMPOTENCY_SCOPE} AND key = $2`,
      [workspace, key],
    );
    return row ?? null;
  });
}

export async function upsertLegacyIdempotencyRow(
  client: SqlClient,
  workspaceId: number | string,
  input: { key: string; method: string; path: string; requestHash: string },
): Promise<void> {
  const workspace = String(workspaceId);
  await withWorkspace(client, workspace, async (tx) => {
    await tx.query(
      `INSERT INTO idempotency_keys
         (workspace_id, actor_key, route, key, method, path, request_hash, status, expires_at)
       VALUES ($1, 'user', '', $2, $3, $4, $5, 'in_progress', now() + interval '24 hours')
       ON CONFLICT (workspace_id, actor_key, route, key) DO UPDATE SET
         method = EXCLUDED.method,
         path = EXCLUDED.path,
         request_hash = EXCLUDED.request_hash,
         status = 'in_progress',
         response_status = NULL,
         response_json = NULL,
         created_at = now(),
         completed_at = NULL,
         expires_at = EXCLUDED.expires_at`,
      [workspace, input.key, input.method, input.path, input.requestHash],
    );
  });
}

export async function deleteLegacyIdempotencyRow(
  client: SqlClient,
  workspaceId: number | string,
  key: string,
): Promise<void> {
  const workspace = String(workspaceId);
  await withWorkspace(client, workspace, async (tx) => {
    await tx.query(
      `DELETE FROM idempotency_keys WHERE ${LEGACY_IDEMPOTENCY_SCOPE} AND key = $2`,
      [workspace, key],
    );
  });
}

export async function completeLegacyIdempotencyRow(
  client: SqlClient,
  workspaceId: number | string,
  key: string,
  responseStatus: number,
  responseJson: string,
): Promise<void> {
  const workspace = String(workspaceId);
  await withWorkspace(client, workspace, async (tx) => {
    await tx.query(
      `UPDATE idempotency_keys
          SET status = 'completed', response_status = $3, response_json = $4::jsonb,
              completed_at = now()
        WHERE ${LEGACY_IDEMPOTENCY_SCOPE} AND key = $2`,
      [workspace, key, responseStatus, responseJson],
    );
  });
}

export async function pruneLegacyIdempotencyRows(client: SqlClient): Promise<number> {
  const result = await client.query(
    `DELETE FROM idempotency_keys
      WHERE completed_at IS NOT NULL AND completed_at < now() - interval '1 day'`,
  );
  return result.rowCount ?? 0;
}

/* ------------------------------------------------------------------ */
/* Two-factor authentication records                                  */
/* ------------------------------------------------------------------ */

export interface TwoFactorAccountRow {
  totpSecret: string | null;
  totpEnabled: boolean;
  totpLastStep: number | null;
  totpRecovery: string | null;
  enabledAt: string | null;
}

/** Reads the active user's two-factor state; a disabled or missing user yields null. */
export async function getTwoFactorAccount(
  client: SqlClient,
  userId: number,
): Promise<TwoFactorAccountRow | null> {
  const row = await client.get<{
    totpSecret: string | null;
    totpEnabled: boolean;
    totpLastStep: number | null;
    totpRecovery: string | null;
    enabledAt: string | null;
  }>(
    `SELECT totp_secret AS "totpSecret", totp_enabled AS "totpEnabled",
            totp_last_step AS "totpLastStep", totp_recovery AS "totpRecovery",
            ${TIMESTAMP_UTC("totp_enabled_at")} AS "enabledAt"
       FROM app_users WHERE id = $1 AND disabled = false`,
    [userId],
  );
  if (!row) return null;
  return {
    totpSecret: row.totpSecret,
    totpEnabled: row.totpEnabled === true,
    totpLastStep: row.totpLastStep == null ? null : Number(row.totpLastStep),
    totpRecovery: row.totpRecovery,
    enabledAt: row.enabledAt ?? null,
  };
}

export async function saveTwoFactorSetup(
  client: SqlClient,
  userId: number,
  packedSecret: string,
  recoveryJson: string,
): Promise<void> {
  await client.query(
    `UPDATE app_users SET totp_secret = $1, totp_enabled = false, totp_last_step = NULL,
       totp_recovery = $2, totp_enabled_at = NULL WHERE id = $3`,
    [packedSecret, recoveryJson, userId],
  );
}

export async function enableTwoFactorAccount(client: SqlClient, userId: number): Promise<void> {
  await client.query(
    `UPDATE app_users SET totp_enabled = true, totp_last_step = NULL,
       totp_enabled_at = now() WHERE id = $1`,
    [userId],
  );
}

export async function setTwoFactorLastStep(
  client: SqlClient,
  userId: number,
  step: number,
): Promise<void> {
  await client.query("UPDATE app_users SET totp_last_step = $2 WHERE id = $1", [userId, step]);
}

export async function setTwoFactorRecoveryHashes(
  client: SqlClient,
  userId: number,
  recoveryJson: string,
): Promise<void> {
  await client.query("UPDATE app_users SET totp_recovery = $2 WHERE id = $1", [
    userId,
    recoveryJson,
  ]);
}

export async function clearTwoFactorAccount(client: SqlClient, userId: number): Promise<void> {
  await client.query(
    `UPDATE app_users SET totp_secret = NULL, totp_enabled = false, totp_last_step = NULL,
       totp_recovery = NULL, totp_enabled_at = NULL WHERE id = $1`,
    [userId],
  );
}

export async function insertTwoFactorChallenge(
  client: SqlClient,
  input: { tokenHash: string; userId: number; ip: string | null; minutes: number },
): Promise<void> {
  await client.query(
    `INSERT INTO two_factor_challenges (token_hash, user_id, ip, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(mins => $4))`,
    [input.tokenHash, input.userId, input.ip, input.minutes],
  );
}

export interface TwoFactorChallengeRow {
  userId: number;
  ip: string | null;
  attempts: number;
  username: string;
}

export async function findTwoFactorChallenge(
  client: SqlClient,
  tokenHash: string,
): Promise<TwoFactorChallengeRow | null> {
  const row = await client.get<{
    userId: string;
    ip: string | null;
    attempts: number;
    username: string;
  }>(
    `SELECT c.user_id::text AS "userId", c.ip, c.attempts, u.username
       FROM two_factor_challenges c JOIN app_users u ON u.id = c.user_id
      WHERE c.token_hash = $1 AND c.expires_at > now() AND u.disabled = false`,
    [tokenHash],
  );
  if (!row) return null;
  return {
    userId: toNumber(row.userId),
    ip: row.ip,
    attempts: Number(row.attempts ?? 0),
    username: row.username,
  };
}

export async function setTwoFactorChallengeAttempts(
  client: SqlClient,
  tokenHash: string,
  attempts: number,
): Promise<void> {
  await client.query("UPDATE two_factor_challenges SET attempts = $2 WHERE token_hash = $1", [
    tokenHash,
    attempts,
  ]);
}

export async function deleteTwoFactorChallenge(
  client: SqlClient,
  tokenHash: string,
): Promise<void> {
  await client.query("DELETE FROM two_factor_challenges WHERE token_hash = $1", [tokenHash]);
}

export async function lockAccessAttempt(
  client: SqlClient,
  input: { username: string; blockedUntil: number },
): Promise<void> {
  await client.query(
    `INSERT INTO access_attempts (username, failures, blocked_until) VALUES ($1, 5, $2)
     ON CONFLICT (username) DO UPDATE SET failures = 5, blocked_until = EXCLUDED.blocked_until`,
    [input.username, input.blockedUntil],
  );
}

export async function insertAccessAuditEvent(
  client: SqlClient,
  userId: number,
  action: string,
): Promise<void> {
  await client.query("INSERT INTO access_audit (user_id, action) VALUES ($1, $2)", [
    userId,
    action,
  ]);
}

export async function pruneTwoFactorChallengeRows(client: SqlClient): Promise<number> {
  const result = await client.query("DELETE FROM two_factor_challenges WHERE expires_at <= now()");
  return result.rowCount ?? 0;
}
