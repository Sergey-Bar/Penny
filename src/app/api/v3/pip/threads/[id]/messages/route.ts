import { addPipMessage, getPipThread, listPipMessages } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/pip/threads/[id]/messages",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const threadId = positiveIdString(params.id);
    if (threadId == null) throw new ApiError("Thread not found", 404, "not_found");
    if (!(await getPipThread(client, workspace.workspaceId, threadId)))
      throw new ApiError("Thread not found", 404, "not_found");
    return {
      messages: await listPipMessages(client, workspace.workspaceId, threadId),
    };
  },
});

export const POST = defineRoute({
  route: "v3/pip/threads/[id]/messages",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, params, body }) => {
    const threadId = positiveIdString(params.id);
    if (threadId == null) throw new ApiError("Thread not found", 404, "not_found");
    if (!(await getPipThread(client, workspace.workspaceId, threadId)))
      throw new ApiError("Thread not found", 404, "not_found");
    const raw = (body ?? {}) as { content?: unknown; role?: unknown };
    const content = typeof raw.content === "string" ? raw.content.trim() : "";
    if (!content || content.length > 12000)
      throw new ApiError("content is required", 400, "bad_request");
    const role = raw.role === "assistant" ? "assistant" : "user";
    return addPipMessage(client, workspace.workspaceId, {
      threadId,
      role,
      content,
      status: "complete",
    });
  },
});
