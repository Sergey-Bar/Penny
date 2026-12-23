import crypto from "node:crypto";
import type { SqlClient } from "../client";

export const DEVICE_TOKEN_PREFIX = "pnd_";
export const DEVICE_TOKEN_PATTERN = /^pnd_[A-Za-z0-9_-]{43}$/;

export interface DevicePrincipal {
  deviceId: string;
  workspaceId: string;
  scopes: string[];
  expiresAt: string;
}

export interface CreateDeviceSessionInput {
  workspaceId: number | bigint | string;
  deviceId: string;
  name: string;
  platform: "ios" | "android" | "desktop" | "web";
  publicKey: Buffer;
  keyId: string;
  scopes: string[];
  ttlSeconds?: number;
}

export function createDeviceToken(): string {
  return `${DEVICE_TOKEN_PREFIX}${crypto.randomBytes(32).toString("base64url")}`;
}

export function hashDeviceToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function isDeviceTokenShape(token: string): boolean {
  return DEVICE_TOKEN_PATTERN.test(token);
}

/**
 * Creates the device plus its one-time token. The caller must already be inside `withWorkspace`;
 * devices and device_tokens are RLS-scoped. The lookup row is intentionally outside RLS because the
 * token is presented before a workspace context exists; it stores only a hash, ids, scopes and times.
 */
export async function createDeviceSession(
  client: SqlClient,
  input: CreateDeviceSessionInput,
): Promise<{ token: string; tokenId: string; expiresAt: string }> {
  const token = createDeviceToken();
  const tokenHash = hashDeviceToken(token);
  const ttl = input.ttlSeconds ?? 90 * 24 * 60 * 60;
  const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
  await client.query(
    `INSERT INTO devices (id, workspace_id, name, platform, public_key, key_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      input.deviceId,
      String(input.workspaceId),
      input.name,
      input.platform,
      input.publicKey,
      input.keyId,
    ],
  );
  const row = await client.get<{ id: string }>(
    `INSERT INTO device_tokens (workspace_id, device_id, name, token_hash, scopes, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [String(input.workspaceId), input.deviceId, input.name, tokenHash, input.scopes, expiresAt],
  );
  if (!row) throw new Error("[sync] could not create a device token");
  await client.query(
    `INSERT INTO device_token_lookup (token_hash, workspace_id, device_id, scopes, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [tokenHash, String(input.workspaceId), input.deviceId, input.scopes, expiresAt],
  );
  return { token, tokenId: row.id, expiresAt };
}

export async function authorizeDevice(
  client: SqlClient,
  token: string,
): Promise<DevicePrincipal | null> {
  if (!isDeviceTokenShape(token)) return null;
  const tokenHash = hashDeviceToken(token);
  const row = await client.get<{
    device_id: string;
    workspace_id: string;
    scopes: string[];
    expires_at: Date;
    revoked_at: Date | null;
  }>(
    `UPDATE device_token_lookup
        SET last_used_at = now()
      WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
      RETURNING device_id, workspace_id, scopes, expires_at, revoked_at`,
    [tokenHash],
  );
  if (!row) return null;
  return {
    deviceId: row.device_id,
    workspaceId: row.workspace_id,
    scopes: row.scopes ?? [],
    expiresAt:
      row.expires_at instanceof Date ? row.expires_at.toISOString() : String(row.expires_at),
  };
}

export async function revokeDeviceToken(client: SqlClient, token: string): Promise<boolean> {
  const tokenHash = hashDeviceToken(token);
  const lookup = await client.get<{ device_id: string }>(
    "UPDATE device_token_lookup SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL RETURNING device_id",
    [tokenHash],
  );
  if (!lookup) return false;
  await client.query("UPDATE device_tokens SET revoked_at = now() WHERE token_hash = $1", [
    tokenHash,
  ]);
  return true;
}

/**
 * Revokes one device only inside the given workspace. Returns false when the device is not in that
 * workspace, so a caller cannot revoke another workspace's bearer tokens by knowing its UUID. The
 * lookup table is intentionally outside RLS, so the workspace filter is explicit there too.
 */
export async function revokeDevice(
  client: SqlClient,
  deviceId: string,
  workspaceId: string | number | bigint,
): Promise<boolean> {
  const workspace = String(workspaceId);
  const revoked = await client.get<{ id: string }>(
    `UPDATE devices SET revoked_at = now()
      WHERE id = $1 AND workspace_id = $2 AND revoked_at IS NULL
      RETURNING id`,
    [deviceId, workspace],
  );
  if (!revoked) {
    const existing = await client.get<{ id: string }>(
      "SELECT id FROM devices WHERE id = $1 AND workspace_id = $2",
      [deviceId, workspace],
    );
    if (!existing) return false;
  }
  await client.query(
    "UPDATE device_tokens SET revoked_at = now() WHERE device_id = $1 AND workspace_id = $2",
    [deviceId, workspace],
  );
  await client.query(
    "UPDATE device_token_lookup SET revoked_at = now() WHERE device_id = $1 AND workspace_id = $2",
    [deviceId, workspace],
  );
  // Companion access and refresh tokens are separate tables; a revoked device loses them at once.
  await client.query(
    `UPDATE device_access_tokens SET revoked_at = now()
      WHERE device_id = $1 AND workspace_id = $2 AND revoked_at IS NULL`,
    [deviceId, workspace],
  );
  await client.query(
    `UPDATE device_access_lookup SET revoked_at = now()
      WHERE device_id = $1 AND workspace_id = $2 AND revoked_at IS NULL`,
    [deviceId, workspace],
  );
  await client.query(
    `UPDATE device_refresh_tokens SET revoked_at = now()
      WHERE device_id = $1 AND workspace_id = $2 AND revoked_at IS NULL`,
    [deviceId, workspace],
  );
  await client.query(
    `UPDATE device_refresh_lookup SET revoked_at = now()
      WHERE device_id = $1 AND workspace_id = $2 AND revoked_at IS NULL`,
    [deviceId, workspace],
  );
  await client.query("DELETE FROM device_request_nonces WHERE device_id = $1", [deviceId]);
  return true;
}

interface DeviceTokenSummary {
  id: string;
  name: string;
  scopes: string[];
  expiresAt: string;
  lastUsedAt: string | null;
}

export interface DeviceSummary {
  id: string;
  name: string;
  platform: string;
  keyId: string;
  createdAt: string;
  lastSeenAt: string | null;
  tokens: DeviceTokenSummary[];
}

interface DeviceRow {
  id: string;
  name: string;
  platform: string;
  key_id: string;
  created_at: Date | string;
  last_seen_at: Date | string | null;
  token_id: string | null;
  token_name: string | null;
  scopes: string[] | null;
  expires_at: Date | string | null;
  last_used_at: Date | string | null;
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/**
 * Lists live devices and their active token metadata. Call inside `withWorkspace`; both tables are
 * RLS-scoped. Token hashes and the raw token are never returned, because the token is shown once at
 * pairing time.
 */
export async function listDevices(
  client: SqlClient,
  workspaceId: string | number | bigint,
): Promise<DeviceSummary[]> {
  const workspace = String(workspaceId);
  const rows = await client.all<DeviceRow>(
    `SELECT d.id, d.name, d.platform, d.key_id, d.created_at,
            COALESCE(
              d.last_seen_at,
              (SELECT max(l2.last_used_at) FROM device_token_lookup l2
                WHERE l2.device_id = d.id AND l2.workspace_id = $1)
            ) AS last_seen_at,
            t.id AS token_id, t.name AS token_name, t.scopes, t.expires_at,
            COALESCE(t.last_used_at, l.last_used_at) AS last_used_at
       FROM devices d
       LEFT JOIN device_tokens t
         ON t.device_id = d.id AND t.revoked_at IS NULL AND t.expires_at > now()
       LEFT JOIN device_token_lookup l
         ON l.token_hash = t.token_hash AND l.workspace_id = $1
      WHERE d.workspace_id = $1 AND d.revoked_at IS NULL
      ORDER BY d.created_at DESC, d.id, t.created_at DESC`,
    [workspace],
  );
  const devices = new Map<string, DeviceSummary>();
  for (const row of rows) {
    let device = devices.get(row.id);
    if (!device) {
      device = {
        id: row.id,
        name: row.name,
        platform: row.platform,
        keyId: row.key_id,
        createdAt: iso(row.created_at),
        lastSeenAt: row.last_seen_at ? iso(row.last_seen_at) : null,
        tokens: [],
      };
      devices.set(row.id, device);
    }
    if (row.token_id && row.token_name && row.expires_at) {
      device.tokens.push({
        id: row.token_id,
        name: row.token_name,
        scopes: row.scopes ?? [],
        expiresAt: iso(row.expires_at),
        lastUsedAt: row.last_used_at ? iso(row.last_used_at) : null,
      });
    }
  }
  return [...devices.values()];
}
