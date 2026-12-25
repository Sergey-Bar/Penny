import { deleteExternalPayment } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const DELETE = defineRoute({
  route: "v3/household/external-payments/[id]",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, params }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("invalid id", 400, "bad_request");
    if (!(await deleteExternalPayment(client, workspace.workspaceId, id)))
      throw new ApiError("not found", 404, "not_found");
    return { success: true };
  },
});
