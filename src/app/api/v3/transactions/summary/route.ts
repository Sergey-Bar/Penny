import { getTransactionsSummary } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/transactions/summary",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const ISO = /^\d{4}-\d{2}-\d{2}$/;
    if (!from || !to) throw new ApiError("from and to are required", 400, "bad_request");
    if (!ISO.test(from) || !ISO.test(to))
      throw new ApiError("from and to must be YYYY-MM-DD", 400, "bad_request");
    const credentialIds = searchParams
      .getAll("credentialIds")
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && value > 0);
    return getTransactionsSummary(client, workspace.workspaceId, from, to, {
      credentialIds: credentialIds.length > 0 ? credentialIds : undefined,
    });
  },
});
