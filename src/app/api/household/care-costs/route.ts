import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { careSummary, createCareCost, listCareCosts } from "@/server/household/care-costs";

export const dynamic = "force-dynamic";

export const GET = handle("household/care-costs", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({
    costs: await listCareCosts(workspaceId),
    summary: await careSummary(workspaceId),
  });
});

export const POST = handle("household/care-costs", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  const cost = await createCareCost(getWorkspaceIdFromRequest(request), body);
  if (!cost) return NextResponse.json({ error: "invalid care cost" }, { status: 400 });
  return NextResponse.json(cost, { status: 201 });
});
