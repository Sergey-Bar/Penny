import { getObligationsSummary } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/obligations",
  method: "GET",
  handler: async ({ client, workspace }) => getObligationsSummary(client, workspace.workspaceId),
});
