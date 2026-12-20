import { listExcludedMerchants } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/excluded-merchants",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    rules: await listExcludedMerchants(client, workspace.workspaceId),
  }),
});
