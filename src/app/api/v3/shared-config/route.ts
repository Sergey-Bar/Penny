import { exportSharedConfig } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** GET /api/v3/shared-config — checksummed snapshot of categories, budgets and rules. */
export const GET = defineRoute({
  route: "v3/shared-config",
  method: "GET",
  roles: ["admin", "editor", "viewer"],
  handler: async ({ client, workspace }) => exportSharedConfig(client, workspace.workspaceId),
});
