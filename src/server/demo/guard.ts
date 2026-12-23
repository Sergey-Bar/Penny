import "server-only";

import { NextResponse } from "next/server";
import { DEMO_BLOCKED_MESSAGE, isDemoMode } from "./mode";
import { isDemoWorkspace } from "./workspace";

/**
 * The demo must not reach a real bank, fund, model host or messaging service.
 * Every route that would leave the machine returns this instead, so the answer
 * to any such attempt is the same message.
 */
export function demoBlockedResponse(): NextResponse | null {
  if (!isDemoMode()) return null;
  return NextResponse.json(
    { error: DEMO_BLOCKED_MESSAGE, code: "demo_read_only" },
    { status: 403 },
  );
}

/** The same fail-closed answer for the in-app demo workspace, which lives beside real data. */
export function demoWorkspaceBlockedResponse(workspaceId: number): NextResponse | null {
  if (!isDemoWorkspace(workspaceId)) return null;
  return NextResponse.json(
    { error: DEMO_BLOCKED_MESSAGE, code: "demo_read_only" },
    { status: 403 },
  );
}
