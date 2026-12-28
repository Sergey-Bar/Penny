import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { syncWatchOnlyWallet } from "@/server/crypto/watch-only";

export const dynamic = "force-dynamic";

export const POST = handle("crypto/watch-only/sync", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as { id?: number } | null;
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id < 1)
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const wallet = await syncWatchOnlyWallet(getWorkspaceIdFromRequest(request), id);
    return NextResponse.json({ wallet });
  } catch (error) {
    return NextResponse.json({ error: domainMessage(error) ?? "Sync failed" }, { status: 400 });
  }
});
