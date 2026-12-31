import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { deleteShare, setShareSettled } from "@/server/db/queries/expense-shares";
import {
  deleteSharePg,
  setShareSettledPg,
} from "@/server/db/queries/transactions/expense-shares-pg";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const idOf = async (params: Promise<{ id: string }>) => {
  return positiveIdString((await params).id);
};

/** Body: { settled: boolean }. */
export const PATCH = handle(
  "shares/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = await idOf(params);
    if (!id) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    const body = (await request.json().catch(() => null)) as { settled?: unknown } | null;
    if (typeof body?.settled !== "boolean")
      return NextResponse.json({ error: "settled must be true or false" }, { status: 400 });
    const workspaceId = getWorkspaceIdFromRequest(request);
    const client = v3Database();
    const changed = client
      ? await setShareSettledPg(client, workspaceId, id, body.settled)
      : setShareSettled(workspaceId, id, body.settled);
    return changed
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);

export const DELETE = handle(
  "shares/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = await idOf(params);
    if (!id) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    const workspaceId = getWorkspaceIdFromRequest(request);
    const client = v3Database();
    const deleted = client
      ? await deleteSharePg(client, workspaceId, id)
      : deleteShare(workspaceId, id);
    return deleted
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);
