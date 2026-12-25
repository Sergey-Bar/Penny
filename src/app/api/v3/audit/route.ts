import { AUDIT_ACTION_PREFIX, listWorkspaceAudit } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { finiteNumber, safePositiveInt } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** GET /api/v3/audit — admin-only audit history, newest first, paginated by id. */
export const GET = defineRoute({
  route: "v3/audit",
  method: "GET",
  roles: ["admin"],
  handler: async ({ client, workspace, request }) => {
    const query = new URL(request.url).searchParams;
    const rawLimit = query.get("limit");
    const limit = rawLimit === null ? 50 : finiteNumber(rawLimit);
    if (limit == null || !Number.isInteger(limit) || limit < 1 || limit > 100)
      throw new ApiError("limit must be between 1 and 100", 400, "bad_request");
    const rawBefore = query.get("before");
    const before = rawBefore === null ? undefined : safePositiveInt(rawBefore);
    if (before === null) throw new ApiError("before must be a positive id", 400, "bad_request");
    const action = query.get("action")?.trim() ?? "";
    if (action && !AUDIT_ACTION_PREFIX.test(action))
      throw new ApiError("action must be a short action prefix", 400, "bad_request");
    return listWorkspaceAudit(client, workspace.workspaceId, {
      limit,
      before,
      actionPrefix: action || undefined,
    });
  },
});
