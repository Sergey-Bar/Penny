import { getSetupStatus } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/setup/status",
  method: "GET",
  handler: async ({ client, workspace }) => getSetupStatus(client, workspace.workspaceId),
});
