import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { listDrafts, createDraft } from "@/server/mcp/drafts";
import {
  mcpWriteEnabled,
  isMcpWriteTool,
  validateMcpWrite,
  MCP_WRITE_TOOLS,
} from "@/server/lib/mcp-write";
import { writeAudit } from "@/server/audit/audit";

export const dynamic = "force-dynamic";

/** GET /api/mcp/drafts — pending and decided drafts; nothing here touches the ledger. */
export const GET = handle("mcp/drafts", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const status = new URL(request.url).searchParams.get("status");
  const allowed = status === "pending" || status === "approved" || status === "rejected";
  return NextResponse.json({
    enabled: mcpWriteEnabled(),
    tools: MCP_WRITE_TOOLS,
    drafts: listDrafts(workspaceId, allowed ? status : undefined),
  });
});

/** POST /api/mcp/drafts — a write tool records a draft. Refused with the flag off. */
export const POST = handle("mcp/drafts", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  if (!mcpWriteEnabled()) {
    return NextResponse.json({ error: "MCP writes are disabled" }, { status: 403 });
  }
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
