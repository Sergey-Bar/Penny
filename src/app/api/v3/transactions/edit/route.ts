import { editTransactions } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/transactions/edit",
  method: "POST",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new ApiError("Invalid edit", 400, "bad_request");
    try {
      return await editTransactions(client, workspace.workspaceId, body as Record<string, unknown>);
    } catch (error) {
      if (error instanceof Error) throw new ApiError(error.message, 400, "bad_request");
      throw error;
    }
  },
});
