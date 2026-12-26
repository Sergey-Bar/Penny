import { z } from "zod";
import { applyMcpDraft, decideMcpDraft, getMcpDraft, mcpWriteEnabled } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const decisionBody = z.object({
  action: z.enum(["approve", "reject"]),
  by: z.string().max(80).optional(),
});

function draftId(params: Record<string, string>): number {
  const id = positiveIdString(params.id);
  if (id == null) throw new ApiError("bad id", 400, "bad_request");
  return id;
}

export const GET = defineRoute({
  route: "v3/mcp/drafts/[id]",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const draft = await getMcpDraft(client, workspace.workspaceId, draftId(params));
    if (!draft) throw new ApiError("not found", 404, "not_found");
    return { draft };
  },
});

/**
 * PATCH /api/v3/mcp/drafts/[id] — approve (and apply once) or reject a pending draft. Both are
 * refused while the MCP write flag is off and both write one audit row with actor: mcp.
 */
export const PATCH = defineRoute({
  route: "v3/mcp/drafts/[id]",
  method: "PATCH",
  idempotent: false,
  body: decisionBody,
  handler: async ({ client, workspace, params, body }) => {
    if (!(await mcpWriteEnabled(client, workspace.workspaceId)))
      throw new ApiError("MCP writes are disabled", 403, "forbidden");
    const id = draftId(params);
    const by = body.by?.trim() ? body.by.trim() : "local";
    if (body.action === "reject") {
      const draft = await decideMcpDraft(client, workspace.workspaceId, id, "rejected", by);
      if (!draft) throw new ApiError("draft is not pending", 409, "conflict");
      return { draft, applied: false };
    }
    const approved = await decideMcpDraft(client, workspace.workspaceId, id, "approved", by);
    if (!approved) throw new ApiError("draft is not pending", 409, "conflict");
    const applied = await applyMcpDraft(client, workspace.workspaceId, id);
    if (!applied.ok)
      throw new ApiError(applied.error, 422, "unprocessable", {
        draft: approved,
        applied: false,
      });
    return { draft: applied.draft, applied: true };
  },
});
