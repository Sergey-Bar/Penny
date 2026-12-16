import crypto from "node:crypto";
import { deviceCreateSchema } from "@penny/contracts";
import { withWorkspace, type SqlClient } from "../client";
import { createDeviceSession, listDevices, revokeDevice, type DeviceSummary } from "./auth";

const SCOPES = ["sync:read", "sync:write", "push:read", "push:write"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listWorkspaceDevices(
  client: SqlClient,
  workspaceId: string | number | bigint,
): Promise<DeviceSummary[]> {
  return withWorkspace(client, workspaceId, (tx) => listDevices(tx, workspaceId));
}

export type PairDeviceResult =
  { ok: true; deviceId: string; token: string; expiresAt: string } | { ok: false };

/** Validates the input, creates the device/token and writes the audit in one transaction. */
export async function pairWorkspaceDevice(
  client: SqlClient,
  workspaceId: string | number | bigint,
  input: unknown,
  actor: string | null = null,
): Promise<PairDeviceResult> {
  const parsed = deviceCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const deviceId = crypto.randomUUID();
  const paired = await withWorkspace(client, workspaceId, async (tx) => {
    const live = await tx.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM devices WHERE workspace_id = $1 AND revoked_at IS NULL",
      [String(workspaceId)],
    );
    if (Number(live?.n ?? 0) >= 20) return null;
    const session = await createDeviceSession(tx, {
      workspaceId,
      deviceId,
      name: parsed.data.name,
      platform: parsed.data.platform,
      publicKey: crypto.randomBytes(32),
      keyId: `pair:${crypto.randomUUID()}`,
      scopes: SCOPES,
      ttlSeconds: 30 * 24 * 60 * 60,
    });
    await tx.query(
      `INSERT INTO audit_log
         (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, $2, 'device.create', 'devices', $3, '{}'::jsonb, $4)`,
      [
        String(workspaceId),
        actor ?? "user",
        deviceId,
        JSON.stringify({
          name: parsed.data.name,
          platform: parsed.data.platform,
          scopes: SCOPES,
          expiresAt: session.expiresAt,
        }),
      ],
    );
    return session;
  });
  if (!paired) return { ok: false };
  return { ok: true, deviceId, ...paired };
}

export type RevokeDeviceResult = "revoked" | "not_found" | "invalid";

/** Revokes a device only inside the given workspace and audits the verified revocation. */
export async function revokeWorkspaceDevice(
  client: SqlClient,
  workspaceId: string | number | bigint,
  deviceId: string,
  actor: string | null = null,
): Promise<RevokeDeviceResult> {
  if (!UUID.test(deviceId)) return "invalid";
  return withWorkspace(client, workspaceId, async (tx) => {
    if (!(await revokeDevice(tx, deviceId, workspaceId))) return "not_found";
    await tx.query(
      `INSERT INTO audit_log
         (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, $2, 'device.revoke', 'devices', $3, '{}'::jsonb, '{}'::jsonb)`,
      [String(workspaceId), actor ?? "user", deviceId],
    );
    return "revoked";
  });
}
