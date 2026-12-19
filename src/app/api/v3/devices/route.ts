import { NextResponse } from "next/server";
import { listWorkspaceDevices, pairWorkspaceDevice } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { requireV3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = defineLegacyRoute("v3/devices", async (request: Request) => {
  const db = requireV3Database();
  const devices = await listWorkspaceDevices(db, v3WorkspaceId(request));
  return NextResponse.json({ devices });
});

export const POST = defineLegacyRoute("v3/devices", async (request: Request) => {
  const db = requireV3Database();
  const body = await request.json().catch(() => null);
  const paired = await pairWorkspaceDevice(
    db,
    v3WorkspaceId(request),
    body,
    request.headers.get("x-penny-user"),
  );
  if (!paired.ok) {
    return NextResponse.json(
      { error: "name and a valid platform are required", code: "bad_request" },
      { status: 400 },
    );
  }
  return NextResponse.json(
    { deviceId: paired.deviceId, token: paired.token, expiresAt: paired.expiresAt },
    { headers: { "cache-control": "no-store" } },
  );
});
