import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { decideDraft, applyDraft, getDraft } from "@/server/mcp/drafts";
import { mcpWriteEnabled } from "@/server/lib/mcp-write";
import { isV3PostgresAuthMode } from "@/server/v3/auth/proxy-auth";

export const dynamic = "force-dynamic";

const idOf = async (params: Promise<{ id: string }>) => {
  const { id } = await params;
  return positiveIdString(id);
};

export const GET = handle(
  "mcp/drafts/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = await idOf(params);
    if (!id) return NextResponse.json({ error: "bad id" }, { status: 400 });
    if (isV3PostgresAuthMode()) {
      const { requireV3Database, v3WorkspaceId } = await import("@/server/v3/db");
      const { getMcpDraft } = await import("@penny/db");
      const draft = await getMcpDraft(requireV3Database(), v3WorkspaceId(request), id);
      return draft
        ? NextResponse.json({ draft })
        : NextResponse.json({ error: "not found" }, { status: 404 });
    }
    const workspaceId = getWorkspaceIdFromRequest(request);
    const draft = getDraft(workspaceId, id);
    return draft
      ? NextResponse.json({ draft })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);

/**
 * PATCH /api/mcp/drafts/[id] — approve, reject or apply. Approving applies; rejecting writes
 * nothing. Both are audited and both require the write flag to be on. The v3 PostgreSQL runtime
 * reads and writes drafts in PostgreSQL only.
 */
export const PATCH = handle(
  "mcp/drafts/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = await idOf(params);
    if (!id) return NextResponse.json({ error: "bad id" }, { status: 400 });
    const body = (await request.json().catch(() => null)) as {
      action?: unknown;
      by?: unknown;
    } | null;
    const by =
      typeof body?.by === "string" && body.by.trim() ? body.by.trim().slice(0, 80) : "local";

    if (isV3PostgresAuthMode()) {
      const { requireV3Database, v3WorkspaceId } = await import("@/server/v3/db");
      const {
        applyMcpDraft,
        decideMcpDraft,
        mcpWriteEnabled: enabledInPg,
      } = await import("@penny/db");
      const client = requireV3Database();
      const workspaceId = v3WorkspaceId(request);
      if (!(await enabledInPg(client, workspaceId))) {
        return NextResponse.json({ error: "MCP writes are disabled" }, { status: 403 });
      }
      if (body?.action === "approve") {
        const approved = await decideMcpDraft(client, workspaceId, id, "approved", by);
        if (!approved) return NextResponse.json({ error: "draft is not pending" }, { status: 409 });
        const applied = await applyMcpDraft(client, workspaceId, id);
        if (!applied.ok) {
          return NextResponse.json(
            { draft: approved, applied: false, error: applied.error },
            { status: 422 },
          );
        }
        return NextResponse.json({ draft: applied.draft, applied: true });
      }
      if (body?.action === "reject") {
        const rejected = await decideMcpDraft(client, workspaceId, id, "rejected", by);
        return rejected
          ? NextResponse.json({ draft: rejected, applied: false })
          : NextResponse.json({ error: "draft is not pending" }, { status: 409 });
      }
      return NextResponse.json({ error: "invalid action" }, { status: 400 });
    }

    const workspaceId = getWorkspaceIdFromRequest(request);
    if (!mcpWriteEnabled()) {
      return NextResponse.json({ error: "MCP writes are disabled" }, { status: 403 });
    }
    if (body?.action === "approve") {
      const approved = decideDraft(workspaceId, id, "approved", by);
      if (!approved) return NextResponse.json({ error: "draft is not pending" }, { status: 409 });
      const applied = applyDraft(workspaceId, id);
      if (!applied.ok) {
        // The approval stands but the apply failed and is reported; the draft is not retried twice.
        return NextResponse.json(
          { draft: approved, applied: false, error: applied.error },
          { status: 422 },
        );
      }
      return NextResponse.json({ draft: applied.draft, applied: true });
    }
    if (body?.action === "reject") {
      const rejected = decideDraft(workspaceId, id, "rejected", by);
      return rejected
        ? NextResponse.json({ draft: rejected, applied: false })
        : NextResponse.json({ error: "draft is not pending" }, { status: 409 });
    }
    return NextResponse.json({ error: "invalid action" }, { status: 400 });
  },
);
