import { readSetting, writeSetting } from "@penny/db";
import { parseProgress } from "@/lib/life-stages";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";
const KEY = "life_checklists";

function parse(raw: string | null): Record<string, string[]> {
  try {
    return parseProgress(JSON.parse(raw ?? "{}"));
  } catch {
    return {};
  }
}

export const GET = defineRoute({
  route: "v3/life",
  method: "GET",
  handler: async ({ client, workspace }) =>
    parse(await readSetting(client, workspace.workspaceId, KEY)),
});

export const PUT = defineRoute({
  route: "v3/life",
  method: "PUT",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = body as { progress?: unknown } | null;
    if (!raw?.progress) throw new ApiError("progress is required", 400, "bad_request");
    const progress = parseProgress(raw.progress);
    await writeSetting(
      client,
      workspace.workspaceId,
      KEY,
      JSON.stringify(progress),
      "life.progress.update",
    );
    return progress;
  },
});
