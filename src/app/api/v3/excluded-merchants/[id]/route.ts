import { deleteExcludedMerchant } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

export const DELETE = defineRoute({
  route: "v3/excluded-merchants/[id]",
  method: "DELETE",
  handler: async ({ client, workspace, params }) => {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id < 1) throw new ApiError("invalid id", 400, "bad_request");
    try {
      const removed = await deleteExcludedMerchant(client, workspace.workspaceId, id);
      if (!removed) throw new ApiError("not found", 404, "not-found");
      return { success: true };
    } catch (error) {
      if (isNamedDomainError(error, "RuleError"))
        throw new ApiError(error.message, 400, error.code);
      throw error;
    }
  },
});
