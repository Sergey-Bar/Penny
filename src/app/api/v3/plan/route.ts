import { israelToday, monthKey } from "@penny/core/dates";
import { getPlanSummary } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/plan",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const url = new URL(request.url);
    const period = url.searchParams.get("period") ?? monthKey(israelToday());
    return getPlanSummary(client, workspace.workspaceId, period);
  },
});
