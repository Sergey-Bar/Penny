import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { addChildSupportPayment } from "@/server/household/child-support";

export const dynamic = "force-dynamic";

export const POST = handle(
  "household/child-support/[id]/payments",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const id = positiveIdString((await params).id);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
    if (!(await addChildSupportPayment(workspaceId, id, body))) {
      return NextResponse.json({ error: "invalid payment" }, { status: 400 });
    }
    return NextResponse.json({ success: true }, { status: 201 });
  },
);
