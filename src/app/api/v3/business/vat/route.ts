import { isISODate } from "@penny/core/dates";
import { estimateVat, businessDeadlines } from "@/server/v3/business";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** GET /api/v3/business/vat?from&to — the estimate and the next deadlines, with year and source. */
export const GET = defineRoute({
  route: "v3/business/vat",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const q = new URL(request.url).searchParams;
    const rawFrom = q.get("from");
    const rawTo = q.get("to");
    const from = rawFrom && isISODate(rawFrom) ? rawFrom : undefined;
    const to = rawTo && isISODate(rawTo) ? rawTo : undefined;
    return {
      estimate: await estimateVat(client, workspace.workspaceId, { from, to }),
      deadlines: await businessDeadlines(client, workspace.workspaceId),
    };
  },
});
