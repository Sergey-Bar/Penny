import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { listResourceSnapshots, takeResourceSnapshot } from "@/server/household/snapshots";

export const dynamic = "force-dynamic";

export const GET = handle("household/snapshots", async (request: Request) => {
  return NextResponse.json({
    snapshots: await listResourceSnapshots(getWorkspaceIdFromRequest(request)),
  });
});

export const POST = handle("household/snapshots", async (request: Request) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const label =
    body && typeof body === "object" && typeof (body as { label?: unknown }).label === "string"
      ? (body as { label: string }).label
      : null;
  return NextResponse.json(await takeResourceSnapshot(getWorkspaceIdFromRequest(request), label), {
    status: 201,
  });
});
