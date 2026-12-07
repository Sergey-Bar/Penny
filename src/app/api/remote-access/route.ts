import { handle, readValidatedJson } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  disableRemoteAccess,
  getRemoteAccess,
  RemoteAccessError,
  remoteAccessStatus,
  setRemoteAccess,
} from "@/server/remote-access/config";
import { lockReauth } from "@/server/lib/lock-reauth";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { demoWorkspaceBlockedResponse } from "@/server/demo/guard";

export const dynamic = "force-dynamic";

const schema = z.object({
  mode: z.enum(["off", "quick", "named", "proxy"]),
  host: z.string().trim().max(253).optional(),
  teamDomain: z.string().trim().max(253).optional(),
  aud: z.string().trim().max(128).optional(),
  users: z.array(z.string().trim().max(254)).max(20).optional(),
  secret: z.string().max(200).optional(),
});

export const GET = handle("remote-access", async () => {
  return NextResponse.json(remoteAccessStatus());
});

export const PUT = handle("remote-access", async (request: Request) => {
  const demoBlocked = demoWorkspaceBlockedResponse(getWorkspaceIdFromRequest(request));
  if (demoBlocked) return demoBlocked;
  const body = await readValidatedJson(request, schema);
  // Enabling remote access opens a second network path: re-ask for the lock passphrase.
  if (body.mode !== "off" && getRemoteAccess().mode === "off") {
    const refused = await lockReauth(body.secret);
    if (refused) return refused;
  }
  try {
    return NextResponse.json(setRemoteAccess(body));
  } catch (error) {
    if (error instanceof RemoteAccessError)
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    throw error;
  }
});

export const DELETE = handle("remote-access", async (request: Request) => {
  const demoBlocked = demoWorkspaceBlockedResponse(getWorkspaceIdFromRequest(request));
  if (demoBlocked) return demoBlocked;
  return NextResponse.json(disableRemoteAccess());
});
