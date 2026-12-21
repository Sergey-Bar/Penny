import { listImportBatches } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/import/batches",
  method: "GET",
  roles: ["admin", "editor"],
  handler: async ({ client, workspace }) => ({
    batches: await listImportBatches(client, workspace.workspaceId),
  }),
});
