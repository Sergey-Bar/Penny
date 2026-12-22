import { getPipSummary } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/pip",
  method: "GET",
  handler: async ({ client, workspace }) => getPipSummary(client, workspace.workspaceId),
});
