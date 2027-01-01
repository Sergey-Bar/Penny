import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import {
  deleteTag as deleteTagPg,
  getTagRows as getTagRowsPg,
  renameTag as renameTagPg,
} from "@penny/db";
import { deleteTag, getTagRows, renameTag } from "@/server/db/queries/transactions";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { v3Database } from "@/server/v3/db";
import { normalizeTag, tagBreakdown, tagTotals } from "@/lib/tags";

/** All tags with totals; `?tag=X` adds that tag's category breakdown. */
export const GET = handle("transactions/tags", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const tag = new URL(request.url).searchParams.get("tag");
  const pg = v3Database();
  const rows = pg ? await getTagRowsPg(pg, String(workspaceId)) : getTagRows(workspaceId);
  return NextResponse.json({
    tags: tagTotals(rows),
    breakdown: tag ? tagBreakdown(rows, tag) : [],
  });
});

/** Rename a tag everywhere: { from, to }. */
export const PATCH = handle("transactions/tags", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as { from?: unknown; to?: unknown } | null;
  const from = normalizeTag(body?.from),
    to = normalizeTag(body?.to);
  if (!from || !to) return NextResponse.json({ error: "Invalid tag" }, { status: 400 });
  if (from === to) return NextResponse.json({ changed: 0 });
  const pg = v3Database();
  const changed = pg
    ? await renameTagPg(pg, String(workspaceId), from, to)
    : renameTag(workspaceId, from, to);
  return NextResponse.json({ changed });
});

/** Remove a tag from every transaction: ?tag=X. */
export const DELETE = handle("transactions/tags", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const tag = normalizeTag(new URL(request.url).searchParams.get("tag"));
  if (!tag) return NextResponse.json({ error: "Invalid tag" }, { status: 400 });
  const pg = v3Database();
  const removed = pg
    ? await deleteTagPg(pg, String(workspaceId), tag)
    : deleteTag(workspaceId, tag);
  return NextResponse.json({ removed });
});
