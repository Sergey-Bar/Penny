import { listImportProfileRows, putImportProfileRow } from "@penny/db";
import { importProfileKey, parseImportProfile } from "@/lib/import/profile";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/import/profiles",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    profiles: (await listImportProfileRows(client, workspace.workspaceId))
      .map((row) => parseImportProfile(row.json))
      .filter((profile) => profile != null),
  }),
});

export const PUT = defineRoute({
  route: "v3/import/profiles",
  method: "PUT",
  roles: ["admin", "editor"],
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const rawProfile = (body as { profile?: unknown } | null)?.profile;
    const parsed = rawProfile == null ? null : parseImportProfile(JSON.stringify(rawProfile));
    if (!parsed || parsed.version !== 2) throw new ApiError("profile is required", 400, "bad_json");
    const key = importProfileKey(parsed);
    await putImportProfileRow(client, workspace.workspaceId, key, JSON.stringify(parsed));
    return { ok: true, key };
  },
});
