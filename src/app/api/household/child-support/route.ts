import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { createChildSupport, listChildSupport } from "@/server/household/child-support";

export const dynamic = "force-dynamic";

export const GET = handle("household/child-support", async (request: Request) => {
  return NextResponse.json({
    arrangements: await listChildSupport(getWorkspaceIdFromRequest(request)),
  });
});

export const POST = handle("household/child-support", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  const arrangement = await createChildSupport(getWorkspaceIdFromRequest(request), body);
  if (!arrangement) return NextResponse.json({ error: "invalid arrangement" }, { status: 400 });
  return NextResponse.json(arrangement, { status: 201 });
});
