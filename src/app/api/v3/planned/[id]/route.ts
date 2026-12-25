import { deletePlannedItem, setPlannedStatus } from "@penny/db";
import { PLANNED_STATUSES, type PlannedStatus } from "@penny/core/planned";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

function failure(error: unknown): never {
  const code =
    typeof error === "string"
      ? error
      : isNamedDomainError(error, "PlannedError")
        ? error.code
        : "bad_request";
  throw new ApiError(code, code === "not-found" ? 404 : 400, code);
}

const bad = (error: string): never => {
  throw new ApiError(error, 400, "bad_request");
};

/** Body: { status } — cancel, restore or mark matched; full edits go through POST /api/v3/planned. */
export const PATCH = defineRoute({
  route: "v3/planned/[id]",
  method: "PATCH",
  handler: async ({ client, workspace, params, body }) => {
    const numericId = positiveIdString(params.id);
    if (numericId == null) return bad("invalid id");
    const status = (body as { status?: unknown } | null)?.status as PlannedStatus | undefined;
    if (!status || !PLANNED_STATUSES.includes(status)) return bad("unknown status");
    try {
      const done = await setPlannedStatus(client, workspace.workspaceId, numericId, status);
      if (!done) throw new ApiError("not found", 404, "not-found");
      return { success: true };
    } catch (error) {
      if (isNamedDomainError(error, "PlannedError")) failure(error);
      throw error;
    }
  },
});

export const DELETE = defineRoute({
  route: "v3/planned/[id]",
  method: "DELETE",
  handler: async ({ client, workspace, params }) => {
    const numericId = positiveIdString(params.id);
    if (numericId == null) return bad("invalid id");
    try {
      const done = await deletePlannedItem(client, workspace.workspaceId, numericId);
      if (!done) throw new ApiError("not found", 404, "not-found");
      return { success: true };
    } catch (error) {
      if (isNamedDomainError(error, "PlannedError")) failure(error);
      throw error;
    }
  },
});
