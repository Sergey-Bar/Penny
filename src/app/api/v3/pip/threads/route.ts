import { createPipThread, getAppSettings, listPipThreads } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/pip/threads",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    threads: await listPipThreads(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/pip/threads",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as { title?: unknown; locale?: unknown };
    if (
      raw.title !== undefined &&
      (typeof raw.title !== "string" ||
        raw.title.trim().length === 0 ||
        raw.title.trim().length > 120)
    )
      throw new ApiError("invalid title", 400, "bad_request");
    const locale =
      raw.locale === "en" ? "en" : raw.locale === "ru" ? "ru" : raw.locale === "fr" ? "fr" : "he";
    const settings = await getAppSettings(client, workspace.workspaceId);
    const profileId =
      ((settings as unknown as { household?: { members?: { id: string }[] } }).household?.members ??
        [])[0]?.id ?? null;
    return createPipThread(client, workspace.workspaceId, {
      profileId: profileId ? Number(profileId) || null : null,
      locale,
      title: typeof raw.title === "string" ? raw.title : undefined,
    });
  },
});
