import { getWealthSummary } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/wealth",
  method: "GET",
  handler: async ({ client, workspace }) => getWealthSummary(client, workspace.workspaceId),
});
