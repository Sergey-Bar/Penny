import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { listDrafts, createDraft } from "@/server/mcp/drafts";
import { mcpWriteEnabled, isMcpWriteTool, validateMcpWrite } from "@/server/lib/mcp-write";
import { MCP_WRITE_TOOLS } from "@/server/lib/mcp-write-contract";
import { writeAudit } from "@/server/audit/audit";
import { isV3PostgresAuthMode } from "@/server/v3/auth/proxy-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/mcp/drafts — the write flag, the five draft tools and the workspace's drafts.
 * In the v3 PostgreSQL runtime the drafts live in PostgreSQL; the v2.2 runtime keeps SQLite.
 */
export const GET = handle("mcp/drafts", async (request: Request) => {
  const status = new URL(request.url).searchParams.get("status");
  const allowed = status === "pending" || status === "approved" || status === "rejected";
  if (isV3PostgresAuthMode()) {
    const { requireV3Database, v3WorkspaceId } = await import("@/server/v3/db");
    const { listMcpDrafts, mcpWriteEnabled: enabledInPg } = await import("@penny/db");
    const client = requireV3Database();
    const workspaceId = v3WorkspaceId(request);
    return NextResponse.json({
      enabled: await enabledInPg(client, workspaceId),
      tools: MCP_WRITE_TOOLS,
      drafts: await listMcpDrafts(
        client,
        workspaceId,
        allowed ? (status as "pending" | "approved" | "rejected") : undefined,
      ),
    });
  }
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({
    enabled: mcpWriteEnabled(),
    tools: MCP_WRITE_TOOLS,
    drafts: listDrafts(workspaceId, allowed ? status : undefined),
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

  if (isV3PostgresAuthMode()) {
    const { requireV3Database, v3WorkspaceId } = await import("@/server/v3/db");
    const { createMcpDraft, mcpWriteEnabled: enabledInPg } = await import("@penny/db");
    const client = requireV3Database();
    const workspaceId = v3WorkspaceId(request);
    if (!(await enabledInPg(client, workspaceId))) {
      return NextResponse.json({ error: "MCP writes are disabled" }, { status: 403 });
    }
    const draft = await createMcpDraft(client, workspaceId, tool, args);
    return NextResponse.json({ draft }, { status: 201 });
  }

  const workspaceId = getWorkspaceIdFromRequest(request);
  if (!mcpWriteEnabled()) {
    return NextResponse.json({ error: "MCP writes are disabled" }, { status: 403 });
  }
  const draft = createDraft(workspaceId, tool, args);
  writeAudit({
    workspaceId,
    actor: "mcp",
    action: "mcp.draft",
    entityType: "mcp_drafts",
    entityId: draft.id,
    after: { tool, args },
  });
  return NextResponse.json({ draft }, { status: 201 });
});
