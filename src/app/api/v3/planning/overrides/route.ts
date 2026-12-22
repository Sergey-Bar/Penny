import { savePlanningOverrides } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** POST /api/v3/planning/overrides — save explicit planning values with an as-of date and audit. */
export const POST = defineRoute({
  route: "v3/planning/overrides",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const raw = body as Record<string, unknown> | null | undefined;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError("invalid planning values", 400, "bad_request");
    const values =
      raw.values && typeof raw.values === "object" && !Array.isArray(raw.values)
        ? (raw.values as Record<string, unknown>)
        : raw;
    return savePlanningOverrides(client, workspace.workspaceId, values);
  },
  idempotent: true,
});
