import { getPlanningInputs } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** GET /api/v3/planning/inputs — auto values from the workspace, overrides and their sources. */
export const GET = defineRoute({
  route: "v3/planning/inputs",
  method: "GET",
  handler: async ({ client, workspace }) => getPlanningInputs(client, workspace.workspaceId),
});
