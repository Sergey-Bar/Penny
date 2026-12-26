import { getPendingFile, setPendingStatus, type PendingStatus } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/import/pending/[id]",
  method: "POST",
  roles: ["admin", "editor"],
  idempotent: true,
  handler: async ({ client, workspace, params, body }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("invalid id", 400, "notFound");
    if (!(await getPendingFile(client, workspace.workspaceId, id)))
      throw new ApiError("Pending file not found", 404, "notFound");
    const action = (body as { action?: unknown } | null)?.action;
    const map: Record<string, PendingStatus> = {
      ignore: "ignored",
      retry: "pending",
      finish: "imported",
    };
    if (typeof action !== "string" || !Object.hasOwn(map, action))
      throw new ApiError("action must be ignore, retry or finish", 400, "bad_request");
    const status = map[action];
    await setPendingStatus(client, workspace.workspaceId, id, status);
    return { ok: true, status };
  },
});
