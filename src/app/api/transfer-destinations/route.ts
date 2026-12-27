import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { createTransferDestination, listTransferDestinations } from "@/server/finance/destinations";

export const dynamic = "force-dynamic";

export const GET = handle("transfer-destinations", async (request: Request) => {
  return NextResponse.json({
    destinations: await listTransferDestinations(getWorkspaceIdFromRequest(request)),
  });
});

export const POST = handle("transfer-destinations", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    kind?: string;
    tracked?: boolean;
    assetId?: number | null;
  } | null;
  if (!body?.name) return NextResponse.json({ error: "name is required" }, { status: 400 });
  try {
    const id = await createTransferDestination(workspaceId, { ...body, name: body.name });
    return NextResponse.json(
      { id, destinations: await listTransferDestinations(workspaceId) },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      { error: domainMessage(error) ?? "Invalid destination" },
      { status: 400 },
    );
  }
});
