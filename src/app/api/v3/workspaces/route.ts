import { createWorkspaceRecord, listWorkspaces } from "@penny/db";
import { parseAvatar } from "@/lib/profile-avatar";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** GET /api/v3/workspaces — every household workspace. */
export const GET = defineRoute({
  route: "v3/workspaces",
  method: "GET",
  workspace: "none",
  handler: async ({ client }) => listWorkspaces(client),
});

/** POST /api/v3/workspaces — create a household workspace with seeded categories. */
export const POST = defineRoute({
  route: "v3/workspaces",
  method: "POST",
  workspace: "none",
  idempotent: true,
  status: 201,
  handler: async ({ client, body }) => {
    const raw = body as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError("invalid body", 400, "bad_request");
    const name = typeof raw.name === "string" ? raw.name : "";
    if (!name.trim()) throw new ApiError("name is required", 400, "bad_request");
    const avatar = parseAvatar(raw);
    if ("error" in avatar) throw new ApiError(avatar.error, 400, "bad_request");
    try {
      return await createWorkspaceRecord(client, {
        name,
        avatarEmoji: avatar.avatarEmoji,
        avatarColor: avatar.avatarColor,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Workspace creation failed";
      throw new ApiError(message, 400, "bad_request");
    }
  },
});
