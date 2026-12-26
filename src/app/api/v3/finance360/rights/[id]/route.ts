import { listEntitlements } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { evaluateWorkspaceRights } from "@/server/v3/finance360/service";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/finance360/rights/[id]",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const rows = await listEntitlements(client, workspace.workspaceId);
    const byCatalog = rows.find((row) => row.catalogId === params.id);
    if (byCatalog) return byCatalog;
    const id = Number(params.id);
    if (Number.isInteger(id) && id > 0) {
      const byId = rows.find((row) => row.id === id);
      if (byId) return byId;
    }
    // Not stored yet: evaluate in memory and find the catalog row.
    const summaries = await evaluateWorkspaceRights(client, workspace.workspaceId, {
      persist: false,
    });
    for (const summary of summaries) {
      const hit = summary.items.find((item) => item.catalogId === params.id || item.id === id);
      if (hit) return hit;
    }
    throw new ApiError("Right not found", 404, "not-found");
  },
});
