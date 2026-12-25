import { getPivot } from "@penny/db";
import { finiteNumber } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** Spending by category for the last ?months= months (3 to 24, default 6). */
export const GET = defineRoute({
  route: "v3/pivot",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const asked = finiteNumber(new URL(request.url).searchParams.get("months") ?? "6");
    const months = asked != null && Number.isInteger(asked) ? Math.min(24, Math.max(3, asked)) : 6;
    return getPivot(client, workspace.workspaceId, months);
  },
});
