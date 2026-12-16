import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createDeviceSession, listDevices, withWorkspace } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

const PLATFORMS = ["ios", "android", "desktop", "web"] as const;
const SCOPES = ["sync:read", "sync:write", "push:read", "push:write"];

export const dynamic = "force-dynamic";

export const GET = handle("v3/devices", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const devices = await withWorkspace(db, v3WorkspaceId(request), (tx) => listDevices(tx));
  return NextResponse.json({ devices });
});

export const POST = handle("v3/devices", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    name?: unknown;
    platform?: unknown;
  } | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const platform = body?.platform;
  if (
    name.length < 1 ||
    name.length > 80 ||
    typeof platform !== "string" ||
    !PLATFORMS.includes(platform as (typeof PLATFORMS)[number])
  ) {
    return NextResponse.json(
      { error: "name and a valid platform are required", code: "bad_request" },
      { status: 400 },
    );
  }
  const workspaceId = v3WorkspaceId(request);
  const deviceId = randomUUID();
  const paired = await withWorkspace(db, workspaceId, async (tx) => {
    const session = await createDeviceSession(tx, {
      workspaceId,
      deviceId,
      name,
      platform: platform as (typeof PLATFORMS)[number],
      publicKey: randomBytes(32),
      keyId: `pair:${randomUUID()}`,
      scopes: SCOPES,
      ttlSeconds: 30 * 24 * 60 * 60,
    });
    await tx.query(
      `INSERT INTO audit_log
         (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'device.create', 'devices', $2, '{}'::jsonb, $3)`,
      [
        workspaceId,
        deviceId,
        JSON.stringify({ name, platform, scopes: SCOPES, expiresAt: session.expiresAt }),
      ],
    );
    return session;
  });
  return NextResponse.json(
    { deviceId, token: paired.token, expiresAt: paired.expiresAt },
    { headers: { "cache-control": "no-store" } },
  );
});
