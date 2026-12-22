import { getHouseholdSummary } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/household",
  method: "GET",
  handler: async ({ client, workspace }) => getHouseholdSummary(client, workspace.workspaceId),
});
