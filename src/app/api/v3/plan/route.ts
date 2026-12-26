import { israelToday, monthKey } from "@penny/core/dates";
import { getPlanSummary } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/plan",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const url = new URL(request.url);
    const period = url.searchParams.get("period") ?? monthKey(israelToday());
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))
      throw new ApiError("period must be YYYY-MM", 400, "bad_request");
    return getPlanSummary(client, workspace.workspaceId, period);
  },
});
