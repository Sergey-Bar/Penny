import { deletePipThread, getPipThread, listPipMessages } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

async function idOf(params: Record<string, string>): Promise<number> {
  const id = positiveIdString(params.id);
  if (id == null) throw new ApiError("not found", 404, "not_found");
  return id;
}

export const GET = defineRoute({
  route: "v3/pip/threads/[id]",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const id = await idOf(params);
    const thread = await getPipThread(client, workspace.workspaceId, id);
    if (!thread) throw new ApiError("Thread not found", 404, "not_found");
    return { thread, messages: await listPipMessages(client, workspace.workspaceId, id) };
  },
});

export const DELETE = defineRoute({
  route: "v3/pip/threads/[id]",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, params }) => {
    const id = await idOf(params);
    if (!(await deletePipThread(client, workspace.workspaceId, id)))
      throw new ApiError("Thread not found", 404, "not_found");
    return { ok: true };
  },
});
