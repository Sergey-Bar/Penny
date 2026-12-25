import { deleteProfile, getProfile, updateProfile } from "@penny/db";
import { parseAvatar } from "@/lib/profile-avatar";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

async function idOf(params: Record<string, string>): Promise<number> {
  const id = positiveIdString(params.id);
  if (id == null) throw new ApiError("not found", 404, "not_found");
  return id;
}

export const PATCH = defineRoute({
  route: "v3/profiles/[id]",
  method: "PATCH",
  idempotent: true,
  handler: async ({ client, workspace, params, body }) => {
    const id = await idOf(params);
    if (!(await getProfile(client, workspace.workspaceId, id)))
      throw new ApiError("not found", 404, "not_found");
    const raw = (body ?? {}) as { name?: unknown };
    const name = typeof raw.name === "string" ? raw.name : "";
    if (!name.trim()) throw new ApiError("name is required", 400, "bad_request");
    const avatar = parseAvatar(body);
    if ("error" in avatar) throw new ApiError(avatar.error, 400, "bad_request");
    return updateProfile(client, workspace.workspaceId, id, name, avatar);
  },
});

export const DELETE = defineRoute({
  route: "v3/profiles/[id]",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, params }) => {
    const id = await idOf(params);
    if (!(await getProfile(client, workspace.workspaceId, id)))
      throw new ApiError("not found", 404, "not_found");
    await deleteProfile(client, workspace.workspaceId, id);
    return { success: true };
  },
});
