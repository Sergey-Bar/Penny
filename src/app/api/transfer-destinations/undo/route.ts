import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { undoTransactionDestination } from "@/server/finance/destinations";

export const dynamic = "force-dynamic";

export const POST = handle("transfer-destinations/undo", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as { token?: string } | null;
  if (!body?.token) return NextResponse.json({ error: "token is required" }, { status: 400 });
  try {
    await undoTransactionDestination(getWorkspaceIdFromRequest(request), body.token);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: domainMessage(error) ?? "Undo failed" }, { status: 400 });
  }
});
