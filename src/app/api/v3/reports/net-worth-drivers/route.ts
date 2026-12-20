import { israelToday } from "@penny/core/dates";
import { getNetWorthReport } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/reports/net-worth-drivers",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const months = Math.min(
      Math.max(
        Math.trunc(Number(new URL(request.url).searchParams.get("months") ?? "12")) || 12,
        1,
      ),
      36,
    );
    return getNetWorthReport(client, workspace.workspaceId, israelToday(), months);
  },
});
