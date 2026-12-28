import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { getPerformancePayload } from "@/server/db/queries/performance";

export const dynamic = "force-dynamic";

export const GET = handle("reports-performance", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const url = new URL(request.url);
  return NextResponse.json(
    await getPerformancePayload(workspaceId, {
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      benchmarkSymbol: url.searchParams.get("benchmark") ?? undefined,
    }),
  );
});
