import { deleteTag, getTagRows, renameTag } from "@penny/db";
import { normalizeTag, tagBreakdown, tagTotals } from "@/lib/tags";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/transactions/tags",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const tag = new URL(request.url).searchParams.get("tag");
    const rows = await getTagRows(client, workspace.workspaceId);
    return {
      tags: tagTotals(rows as never),
      breakdown: tag ? tagBreakdown(rows as never, tag) : [],
    };
  },
});

export const PATCH = defineRoute({
  route: "v3/transactions/tags",
  method: "PATCH",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as { from?: unknown; to?: unknown };
    const from = normalizeTag(raw.from);
    const to = normalizeTag(raw.to);
    if (!from || !to) throw new ApiError("Invalid tag", 400, "bad_request");
    return { changed: from === to ? 0 : await renameTag(client, workspace.workspaceId, from, to) };
  },
});

export const DELETE = defineRoute({
  route: "v3/transactions/tags",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, request }) => {
    const tag = normalizeTag(new URL(request.url).searchParams.get("tag"));
    if (!tag) throw new ApiError("Invalid tag", 400, "bad_request");
    return { removed: await deleteTag(client, workspace.workspaceId, tag) };
  },
});
