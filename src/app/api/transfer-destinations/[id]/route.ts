import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import {
  deleteTransferDestination,
  updateTransferDestination,
} from "@/server/finance/destinations";
import { positiveIdString } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

export const PATCH = handle(
  "transfer-destinations/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = positiveIdString((await params).id);
    if (id == null) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    try {
      const ok = updateTransferDestination(getWorkspaceIdFromRequest(request), id, body);
      if (!ok) return NextResponse.json({ error: "not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    } catch (error) {
      return NextResponse.json(
        { error: domainMessage(error) ?? "Invalid destination" },
        { status: 400 },
      );
    }
  },
);

export const DELETE = handle(
  "transfer-destinations/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = positiveIdString((await params).id);
    if (id == null) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    const ok = deleteTransferDestination(getWorkspaceIdFromRequest(request), id);
    return ok
      ? new NextResponse(null, { status: 204 })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);
