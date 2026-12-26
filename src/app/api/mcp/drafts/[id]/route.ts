import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { decideDraft, applyDraft, getDraft } from "@/server/mcp/drafts";
import { mcpWriteEnabled as enabledInPg } from "@penny/db";
import { isV3PostgresAuthMode } from "@/server/v3/auth/proxy-auth";
import { requireV3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const idOf = async (params: Promise<{ id: string }>) => {
  const { id } = await params;
  const value = Number(id);
  return Number.isInteger(value) && value > 0 ? value : null;
};

function workspaceOf(request: Request): number {
  if (isV3PostgresAuthMode()) return Number(v3WorkspaceId(request));
  return getWorkspaceIdFromRequest(request);
}

export const GET = handle(
  "mcp/drafts/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = await idOf(params);
    if (!id) return NextResponse.json({ error: "bad id" }, { status: 400 });
    const workspaceId = workspaceOf(request);
    const draft = await getDraft(workspaceId, id);
    return draft
      ? NextResponse.json({ draft })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);

/**
 * PATCH /api/mcp/drafts/[id] — approve, reject or apply. Approving applies; rejecting writes
 * nothing. Both are audited and both require the write flag to be on. Drafts are read and written
 * in PostgreSQL only.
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

    const workspaceId = workspaceOf(request);
    const client = requireV3Database();
    if (!(await enabledInPg(client, String(workspaceId)))) {
      return NextResponse.json({ error: "MCP writes are disabled" }, { status: 403 });
    }
    if (body?.action === "approve") {
      const approved = await decideDraft(workspaceId, id, "approved", by);
      if (!approved) return NextResponse.json({ error: "draft is not pending" }, { status: 409 });
      const applied = await applyDraft(workspaceId, id);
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
      const rejected = await decideDraft(workspaceId, id, "rejected", by);
      return rejected
        ? NextResponse.json({ draft: rejected, applied: false })
        : NextResponse.json({ error: "draft is not pending" }, { status: 409 });
    }
    return NextResponse.json({ error: "invalid action" }, { status: 400 });
  },
);
