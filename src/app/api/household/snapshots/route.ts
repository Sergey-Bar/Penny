import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { listResourceSnapshots, takeResourceSnapshot } from "@/server/household/snapshots";

export const dynamic = "force-dynamic";

export const GET = handle("household/snapshots", async (request: Request) => {
  return NextResponse.json({
    snapshots: listResourceSnapshots(getWorkspaceIdFromRequest(request)),
  });
});

export const POST = handle("household/snapshots", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as { label?: unknown } | null;
  const label = typeof body?.label === "string" ? body.label : null;
  return NextResponse.json(takeResourceSnapshot(getWorkspaceIdFromRequest(request), label), {
    status: 201,
  });
});
