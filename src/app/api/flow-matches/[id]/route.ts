import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { cancelFlowMatch } from "@/server/db/queries/flow-matches";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { positiveIdString } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

/** Undoes the match: the rows return to their previous classification and stay out of auto-matching. */
export const DELETE = handle(
  "flow-matches/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const matchId = positiveIdString(id);
    if (matchId == null) {
      return NextResponse.json({ error: "invalid id" }, { status: 400 });
    }
    return cancelFlowMatch(workspaceId, matchId)
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);
