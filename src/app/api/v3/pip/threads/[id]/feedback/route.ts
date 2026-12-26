import { addPipFeedback, getPipThread } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString, safePositiveInt } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/pip/threads/[id]/feedback",
  method: "POST",
  idempotent: true,
  handler: async ({ client, workspace, params, body }) => {
    const threadId = positiveIdString(params.id);
    if (threadId == null) throw new ApiError("Thread not found", 404, "not_found");
    if (!(await getPipThread(client, workspace.workspaceId, threadId)))
      throw new ApiError("Thread not found", 404, "not_found");
    const raw = (body ?? {}) as { messageId?: unknown; helpful?: unknown; reason?: unknown };
    const messageId = safePositiveInt(raw.messageId);
    if (messageId === null || typeof raw.helpful !== "boolean")
      throw new ApiError("messageId and helpful are required", 400, "bad_request");
    await addPipFeedback(client, workspace.workspaceId, {
      threadId,
      messageId,
      helpful: raw.helpful,
      reason: typeof raw.reason === "string" ? raw.reason.slice(0, 500) : null,
    });
    return { ok: true };
  },
});
