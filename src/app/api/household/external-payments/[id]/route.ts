import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { deleteExternalPayment } from "@/server/household/external-payments";

export const dynamic = "force-dynamic";

export const DELETE = handle(
  "household/external-payments/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const id = positiveIdString((await params).id);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    if (!(await deleteExternalPayment(workspaceId, id))) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  },
);
