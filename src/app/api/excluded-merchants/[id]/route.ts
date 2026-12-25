import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { deleteExcludedMerchant } from "@/server/db/queries/excluded-merchants";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

export const DELETE = handle(
  "excluded-merchants/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const numericId = positiveIdString(id);
    if (numericId == null) {
      return NextResponse.json({ error: "invalid id" }, { status: 400 });
    }
    const removed = deleteExcludedMerchant(workspaceId, numericId);
    if (!removed) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  },
);
