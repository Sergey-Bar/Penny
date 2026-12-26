import "server-only";

import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { requireV3Database } from "@/server/v3/db";
import { mcpFinanceWorkspaceId, mcpProtection } from "@/server/v3/finance360/mcp";

export const dynamic = "force-dynamic";

export const GET = handle("mcp/finance360/protection", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = mcpFinanceWorkspaceId(request);
  const raw = new URL(request.url).searchParams.get("memberId");
  const memberId = raw && /^\d+$/.test(raw) ? Number(raw) : undefined;
  return NextResponse.json(await mcpProtection(client, workspaceId, memberId));
});
