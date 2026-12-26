import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { isDemoWorkspace, resetDemoWorkspace } from "@/server/demo/workspace";
import { isDemoMode, isReadOnlyDemo } from "@/server/demo/mode";
import { currentUser } from "@/server/lib/user-access";
import { requestAccessEnabled } from "@/server/lib/auth-headers";
import { listProfiles } from "@/server/db/queries/profiles";

export const dynamic = "force-dynamic";

async function validJsonBody(request: Request): Promise<boolean> {
  const text = await request.text().catch(() => "");
  if (!text.trim()) return true;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export const POST = handle("demo/reset", async (request: Request) => {
  if (!(await validJsonBody(request))) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  if (isDemoMode() || isReadOnlyDemo()) {
    return NextResponse.json({ error: "The demo cannot be reset here" }, { status: 403 });
  }
  const workspaceId = getWorkspaceIdFromRequest(request);
  if (!isDemoWorkspace(workspaceId)) {
    return NextResponse.json({ error: "Not in a demo workspace" }, { status: 409 });
  }
  const access = requestAccessEnabled(request);
  const user = access ? currentUser(request) : null;
  if (access && !user) {
    return NextResponse.json({ error: "Sign in to reset the demo" }, { status: 403 });
  }
  const result = resetDemoWorkspace(user);
  return NextResponse.json({
    ...result,
    profiles: listProfiles().filter((profile) => profile.workspaceId === result.workspace.id),
  });
});
