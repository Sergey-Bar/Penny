import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { comparableRange, listComparables, saveComparables } from "@/server/finance/comparables";

export const dynamic = "force-dynamic";

export const GET = handle("property-comparables", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({
    comparables: listComparables(workspaceId),
    range: comparableRange(workspaceId),
  });
});

export const PUT = handle("property-comparables", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as { comparables?: unknown } | null;
  try {
    const comparables = await saveComparables(workspaceId, body?.comparables);
    return NextResponse.json({ comparables, range: comparableRange(workspaceId) });
  } catch (error) {
    return NextResponse.json(
      { error: domainMessage(error) ?? "Invalid comparables" },
      { status: 400 },
    );
  }
});
