import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { isDemoWorkspace, startDemoWorkspace } from "@/server/demo/workspace";
import { isDemoMode, isReadOnlyDemo } from "@/server/demo/mode";
import { currentUser } from "@/server/lib/user-access";
import { requestAccessEnabled } from "@/server/lib/auth-headers";
import { listProfiles } from "@/server/db/queries/profiles";

export const dynamic = "force-dynamic";

const available = () => !isDemoMode() && !isReadOnlyDemo();

export const GET = handle("demo", async (request: Request) => {
  let workspaceId: number | null = null;
  try {
    workspaceId = getWorkspaceIdFromRequest(request);
  } catch {
    workspaceId = null;
  }
  const active = workspaceId != null && isDemoWorkspace(workspaceId);
  return NextResponse.json({
    available: available(),
    active,
    readOnly: isReadOnlyDemo(),
    workspaceId: active ? workspaceId : null,
    profiles: active ? listProfiles().filter((profile) => profile.workspaceId === workspaceId) : [],
  });
});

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

export const POST = handle("demo", async (request: Request) => {
  if (!(await validJsonBody(request))) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  if (!available()) {
    return NextResponse.json({ error: "The demo is not available here" }, { status: 403 });
  }
  const access = requestAccessEnabled(request);
  const user = access ? currentUser(request) : null;
  if (access && !user) {
    return NextResponse.json({ error: "Sign in to open the demo" }, { status: 403 });
  }
  const result = startDemoWorkspace(user);
  return NextResponse.json({
    ...result,
    profiles: listProfiles().filter((profile) => profile.workspaceId === result.workspace.id),
  });
});
