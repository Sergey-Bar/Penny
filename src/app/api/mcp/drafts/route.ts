import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { listDrafts, createDraft } from "@/server/mcp/drafts";
import { mcpWriteEnabled as enabledInPg } from "@penny/db";
import { MCP_WRITE_TOOLS, isMcpWriteTool, validateMcpWrite } from "@/server/lib/mcp-write-contract";
import { isV3PostgresAuthMode } from "@/server/v3/auth/proxy-auth";
import { requireV3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

function workspaceOf(request: Request): number {
  if (isV3PostgresAuthMode()) return Number(v3WorkspaceId(request));
  return getWorkspaceIdFromRequest(request);
}

/**
 * GET /api/mcp/drafts — the write flag, the five draft tools and the workspace's drafts.
 * Drafts live in PostgreSQL in every runtime.
 */
export const GET = handle("mcp/drafts", async (request: Request) => {
  const status = new URL(request.url).searchParams.get("status");
  const allowed = status === "pending" || status === "approved" || status === "rejected";
  const workspaceId = workspaceOf(request);
  const client = requireV3Database();
  return NextResponse.json({
    enabled: await enabledInPg(client, String(workspaceId)),
    tools: MCP_WRITE_TOOLS,
    drafts: await listDrafts(workspaceId, allowed ? status : undefined),
  });
});

/** POST /api/mcp/drafts — a write tool records a draft. Refused with the flag off. */
export const POST = handle("mcp/drafts", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as {
    tool?: unknown;
    args?: unknown;
  } | null;
  const tool = body?.tool;
  if (!isMcpWriteTool(tool)) {
    return NextResponse.json({ error: "unknown write tool" }, { status: 400 });
  }
  const args =
    body?.args && typeof body.args === "object" && !Array.isArray(body.args)
      ? (body.args as Record<string, unknown>)
      : {};
  const error = validateMcpWrite(tool, args);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const workspaceId = workspaceOf(request);
  const client = requireV3Database();
  if (!(await enabledInPg(client, String(workspaceId)))) {
    return NextResponse.json({ error: "MCP writes are disabled" }, { status: 403 });
  }
  const draft = await createDraft(workspaceId, tool, args);
  return NextResponse.json({ draft }, { status: 201 });
});
