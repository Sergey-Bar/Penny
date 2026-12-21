import { countPendingInbox, inboxStatusCounts } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/documents/status",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    counts: await inboxStatusCounts(client, workspace.workspaceId),
    pending: await countPendingInbox(client, workspace.workspaceId),
  }),
});
