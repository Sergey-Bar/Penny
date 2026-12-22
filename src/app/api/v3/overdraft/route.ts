import { israelToday } from "@penny/core/dates";
import { getOverdraft } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/overdraft",
  method: "GET",
  handler: async ({ client, workspace }) =>
    getOverdraft(client, workspace.workspaceId, israelToday()),
});
