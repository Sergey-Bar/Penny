import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { positiveIdString } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

export const DELETE = handle(
  "credit-scores/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = positiveIdString((await params).id);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    const gone =
      getDb()
        .prepare("DELETE FROM credit_scores WHERE workspace_id = ? AND id = ?")
        .run(getWorkspaceIdFromRequest(request), id).changes > 0;
    return gone
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);
