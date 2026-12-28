import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { withWorkspace } from "@penny/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const DELETE = handle(
  "credit-scores/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = positiveIdString((await params).id);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    const workspaceId = String(getWorkspaceIdFromRequest(request));
    const client = requireV3Database();
    const gone = await withWorkspace(client, workspaceId, async (tx) => {
      const result = await tx.query(
        "DELETE FROM credit_scores WHERE workspace_id = $1 AND id = $2",
        [workspaceId, id],
      );
      return Number(result.rowCount ?? 0) > 0;
    });
    return gone
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);
