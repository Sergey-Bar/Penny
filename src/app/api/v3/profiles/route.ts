import { createProfile, listProfiles } from "@penny/db";
import { parseAvatar } from "@/lib/profile-avatar";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/profiles",
  method: "GET",
  handler: async ({ client, workspace }) => listProfiles(client, workspace.workspaceId),
});

export const POST = defineRoute({
  route: "v3/profiles",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as { name?: unknown };
    const name = typeof raw.name === "string" ? raw.name : "";
    if (!name.trim()) throw new ApiError("name is required", 400, "bad_request");
    const avatar = parseAvatar(body);
    if ("error" in avatar) throw new ApiError(avatar.error, 400, "bad_request");
    return createProfile(client, workspace.workspaceId, name, avatar);
  },
});
