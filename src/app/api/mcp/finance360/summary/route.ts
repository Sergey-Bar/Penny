import "server-only";

import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { requireV3Database } from "@/server/v3/db";
import { mcpFinanceWorkspaceId, mcpSummary } from "@/server/v3/finance360/mcp";

export const dynamic = "force-dynamic";

/** GET /api/mcp/finance360/summary — read-only 360 summary for the local MCP server. */
export const GET = handle("mcp/finance360/summary", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = mcpFinanceWorkspaceId(request);
  return NextResponse.json(await mcpSummary(client, workspaceId));
});
