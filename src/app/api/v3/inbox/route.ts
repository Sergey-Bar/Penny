import { countPendingInbox, listInbox } from "@penny/db";
import { finiteNumber } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

function integerParam(raw: string | null, fallback: number): number {
  if (raw === null) return fallback;
  const value = finiteNumber(raw);
  return value != null ? Math.trunc(value) : fallback;
}

export const GET = defineRoute({
  route: "v3/inbox",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const q = new URL(request.url).searchParams;
    const status = q.get("status") ?? undefined;
    const limit = integerParam(q.get("limit"), 100);
    const offset = integerParam(q.get("offset"), 0);
    return {
      documents: await listInbox(client, workspace.workspaceId, {
        status,
        limit,
        offset,
      }),
      pending: await countPendingInbox(client, workspace.workspaceId),
    };
  },
});
