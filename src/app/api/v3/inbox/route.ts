import { countPendingInbox, listInbox } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/inbox",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const q = new URL(request.url).searchParams;
    const status = q.get("status") ?? undefined;
    const limit = Number(q.get("limit") ?? 100);
    const offset = Number(q.get("offset") ?? 0);
    return {
      documents: await listInbox(client, workspace.workspaceId, {
        status,
        limit: Number.isFinite(limit) ? limit : 100,
        offset: Number.isFinite(offset) ? offset : 0,
      }),
      pending: await countPendingInbox(client, workspace.workspaceId),
    };
  },
});
