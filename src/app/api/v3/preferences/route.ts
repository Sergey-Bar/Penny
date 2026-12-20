import { getPreference, isPreferenceKey, preferenceProfile, setPreference } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

const bad = (error: string): never => {
  throw new ApiError(error, 400, "bad_request");
};

const profileId = (request: Request): number | null => {
  const id = Number(request.headers.get("x-profile-id"));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

export const GET = defineRoute({
  route: "v3/preferences",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const key = new URL(request.url).searchParams.get("key");
    if (!isPreferenceKey(key)) return bad("Invalid preference");
    const profile = await preferenceProfile(client, workspace.workspaceId, key, profileId(request));
    return getPreference(client, workspace.workspaceId, profile, key);
  },
});

/** Body: { key, revision, value } — the revision is the optimistic lock. */
export const PUT = defineRoute({
  route: "v3/preferences",
  method: "PUT",
  handler: async ({ client, workspace, body, request }) => {
    const input = body as { key?: unknown; revision?: unknown; value?: unknown } | null;
    if (
      !input ||
      !isPreferenceKey(input.key) ||
      !Number.isSafeInteger(input.revision) ||
      (input.revision as number) < 0 ||
      JSON.stringify(input.value ?? null).length > 64000
    )
      return bad("Invalid preference");
    const profile = await preferenceProfile(
      client,
      workspace.workspaceId,
      input.key,
      profileId(request),
    );
    try {
      const revision = await setPreference(
        client,
        workspace.workspaceId,
        profile,
        input.key,
        input.revision as number,
        input.value,
      );
      return { revision };
    } catch (error) {
      if (isNamedDomainError(error, "PreferenceError"))
        throw new ApiError(error.message, error.code === "conflict" ? 409 : 400, error.code);
      throw error;
    }
  },
});
