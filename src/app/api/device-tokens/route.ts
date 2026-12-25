import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { createDeviceToken, listDeviceTokens, revokeDeviceToken } from "@/server/lib/device-tokens";
import { demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import { positiveIdString } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

export const GET = handle("device-tokens", async (request: Request) => {
  return NextResponse.json({
    tokens: listDeviceTokens(getDb(), getWorkspaceIdFromRequest(request)),
  });
});

/** Creates a token; the response is the only time the token itself is shown. */
export const POST = handle("device-tokens", async (request: Request) => {
  const demoBlocked = demoWorkspaceBlockedResponse(getWorkspaceIdFromRequest(request));
  if (demoBlocked) return demoBlocked;
  const ws = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
  if (typeof body?.name !== "string" || !body.name.trim())
    return NextResponse.json({ error: "name_required" }, { status: 400 });
  return NextResponse.json(createDeviceToken(getDb(), ws, body.name));
});

export const DELETE = handle("device-tokens", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  const id = positiveIdString(new URL(request.url).searchParams.get("id"));
  if (id == null) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  return NextResponse.json({ revoked: revokeDeviceToken(getDb(), ws, id) });
});
