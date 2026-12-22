import { deleteWorkspaceRecord, getWorkspace, updateWorkspaceRecord } from "@penny/db";
import { parseAvatar } from "@/lib/profile-avatar";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/workspaces/[id]",
  method: "GET",
  workspace: "none",
  handler: async ({ client, params }) => {
    const row = await getWorkspace(client, params.id);
    if (!row) throw new ApiError("not found", 404, "not_found");
    return row;
  },
});

/** PATCH /api/v3/workspaces/[id] — rename/avatar a non-demo workspace. */
export const PATCH = defineRoute({
  route: "v3/workspaces/[id]",
  method: "PATCH",
  workspace: "none",
  idempotent: true,
  handler: async ({ client, params, body }) => {
    const raw = body as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError("invalid body", 400, "bad_request");
    const existing = await getWorkspace(client, params.id);
    if (!existing) throw new ApiError("not found", 404, "not_found");
    if (existing.isDemo)
      throw new ApiError("The demo workspace cannot be changed here", 403, "demo");
    const name = typeof raw.name === "string" ? raw.name : "";
    if (!name.trim()) throw new ApiError("name is required", 400, "bad_request");
    const avatar = parseAvatar(raw);
    if ("error" in avatar) throw new ApiError(avatar.error, 400, "bad_request");
    try {
      return await updateWorkspaceRecord(client, params.id, {
        name,
        avatarEmoji: avatar.avatarEmoji,
        avatarColor: avatar.avatarColor,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Workspace update failed";
      throw new ApiError(
        message,
        message === "The demo workspace cannot be renamed" ? 403 : 400,
        "bad_request",
      );
    }
  },
});

export const DELETE = defineRoute({
  route: "v3/workspaces/[id]",
  method: "DELETE",
  workspace: "none",
  idempotent: true,
  handler: async ({ client, params }) => {
    const existing = await getWorkspace(client, params.id);
    if (!existing) throw new ApiError("not found", 404, "not_found");
    try {
      await deleteWorkspaceRecord(client, params.id);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Workspace delete failed";
      const status = message.includes("demo") ? 403 : message.includes("only") ? 409 : 400;
      throw new ApiError(message, status, status === 409 ? "last-workspace" : "demo");
    }
  },
});
