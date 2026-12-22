import { z } from "zod";
import { createMcpDraft, listMcpDrafts, mcpWriteEnabled } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { MCP_WRITE_TOOLS, isMcpWriteTool, validateMcpWrite } from "@/server/lib/mcp-write-contract";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const draftBody = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).optional(),
});

/** GET /api/v3/mcp/drafts — the write flag, the five allowed tools and the drafts of a workspace. */
export const GET = defineRoute({
  route: "v3/mcp/drafts",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const status = new URL(request.url).searchParams.get("status");
    const allowed = status === "pending" || status === "approved" || status === "rejected";
    return {
      enabled: await mcpWriteEnabled(client, workspace.workspaceId),
      tools: MCP_WRITE_TOOLS,
      drafts: await listMcpDrafts(
        client,
        workspace.workspaceId,
        allowed ? (status as "pending" | "approved" | "rejected") : undefined,
      ),
    };
  },
});

/** POST /api/v3/mcp/drafts — record a pending draft. Refused with the flag off. Nothing is applied. */
export const POST = defineRoute({
  route: "v3/mcp/drafts",
  method: "POST",
  idempotent: false,
  body: draftBody,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    if (!(await mcpWriteEnabled(client, workspace.workspaceId)))
      throw new ApiError("MCP writes are disabled", 403, "forbidden");
    if (!isMcpWriteTool(body.tool)) throw new ApiError("unknown write tool", 400, "bad_request");
    const args = body.args ?? {};
    const error = validateMcpWrite(body.tool, args);
    if (error) throw new ApiError(error, 400, "bad_request");
    const draft = await createMcpDraft(client, workspace.workspaceId, body.tool, args);
    return { draft };
  },
});
