import { estimateVat, businessDeadlines } from "@/server/v3/business";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** GET /api/v3/business/vat?from&to — the estimate and the next deadlines, with year and source. */
export const GET = defineRoute({
  route: "v3/business/vat",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const q = new URL(request.url).searchParams;
    const from = ISO.test(q.get("from") ?? "") ? q.get("from")! : undefined;
    const to = ISO.test(q.get("to") ?? "") ? q.get("to")! : undefined;
    return {
      estimate: await estimateVat(client, workspace.workspaceId, { from, to }),
      deadlines: await businessDeadlines(client, workspace.workspaceId),
    };
  },
});
