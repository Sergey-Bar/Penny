import { NextResponse } from "next/server";
import { createProfile, listProfiles } from "@/server/db/queries/profiles";
import { parseAvatar } from "@/lib/profile-avatar";

import { errorResponse, handle } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

export const GET = handle("profiles", async () => {
  return NextResponse.json(listProfiles());
});

export const POST = handle("profiles", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name : "";
  if (!name.trim()) return NextResponse.json({ error: "name is required" }, { status: 400 });
  const avatar = parseAvatar(body);
  if ("error" in avatar) return NextResponse.json({ error: avatar.error }, { status: 400 });
  try {
    return NextResponse.json(createProfile(name, avatar, getWorkspaceIdFromRequest(request)), {
      status: 201,
    });
  } catch (err) {
    return errorResponse("profiles", err);
  }
});
