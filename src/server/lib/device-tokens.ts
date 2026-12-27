import "server-only";

import crypto from "crypto";
import { withWorkspace, type SqlClient } from "@penny/db";

/**
 * Per-device tokens for phone quick-add. A token is 32 random bytes; only its SHA-256 is kept,
 * so a copied database does not hand out working tokens. Shown once, revocable one by one.
 */
const PREFIX = "pdt_";
const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export interface DeviceToken {
  id: number;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export async function createDeviceToken(
  client: SqlClient,
  ws: number,
  name: string,
): Promise<{ id: number; token: string }> {
  const clean = name.trim().slice(0, 40);
  if (!clean) throw new Error("name required");
  const token = PREFIX + crypto.randomBytes(32).toString("base64url");
  const row = await withWorkspace(client, String(ws), (tx) =>
    tx.get<{ id: string }>(
      `INSERT INTO device_tokens (workspace_id, name, token_hash)
       VALUES ($1, $2, $3) RETURNING id::text AS id`,
      [String(ws), clean, hash(token)],
    ),
  );
  if (!row) throw new Error("token creation failed");
  return { id: Number(row.id), token };
}

export async function listDeviceTokens(client: SqlClient, ws: number): Promise<DeviceToken[]> {
  return withWorkspace(client, String(ws), async (tx) => {
    const rows = await tx.all<{
      id: string;
      name: string;
      created_at: string;
      last_used_at: string | null;
    }>(
      `SELECT id::text AS id, name,
              to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS created_at,
              to_char(last_used_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS last_used_at
         FROM device_tokens WHERE workspace_id = $1 ORDER BY id`,
      [String(ws)],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at,
    }));
  });
}

export async function revokeDeviceToken(
  client: SqlClient,
  ws: number,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, String(ws), async (tx) => {
    const result = await tx.query("DELETE FROM device_tokens WHERE workspace_id = $1 AND id = $2", [
      String(ws),
      id,
    ]);
    return (result.rowCount ?? 0) > 0;
  });
}

/**
 * The workspace an `Authorization: Bearer <token>` header belongs to, or null. The token is
 * presented before a workspace context exists, so the caller passes a client that can look up the
 * unique hash index (the owner client in the running app).
 */
export async function verifyDeviceToken(
  client: SqlClient,
  authorization: string | null,
): Promise<{ id: number; workspaceId: number } | null> {
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token || !token.startsWith(PREFIX) || token.length > 100) return null;
  // Lookup by hash of a 256-bit secret: timing of the index lookup reveals nothing usable.
  const row = await client.get<{ id: string; workspace_id: string }>(
    `UPDATE device_tokens SET last_used_at = now()
      WHERE token_hash = $1
     RETURNING id::text AS id, workspace_id::text AS workspace_id`,
    [hash(token)],
  );
  return row ? { id: Number(row.id), workspaceId: Number(row.workspace_id) } : null;
}
