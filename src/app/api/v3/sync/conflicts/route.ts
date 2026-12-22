import { listWorkspaceConflicts } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/sync/conflicts",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    conflicts: await listWorkspaceConflicts(client, workspace.workspaceId),
  }),
});
