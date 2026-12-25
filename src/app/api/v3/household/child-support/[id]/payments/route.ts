import { addChildSupportPayment, type ChildSupportPaymentInput } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/household/child-support/[id]/payments",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, params, body }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("invalid id", 400, "bad_request");
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new ApiError("invalid JSON", 400, "bad_request");
    if (
      !(await addChildSupportPayment(
        client,
        workspace.workspaceId,
        id,
        body as unknown as ChildSupportPaymentInput,
      ))
    )
      throw new ApiError("invalid payment", 400, "bad_request");
    return { success: true };
  },
});
