import { getTransactionsSummary } from "@penny/db";
import { isISODate } from "@penny/core/dates";
import { ApiError } from "@/server/lib/api-error";
import { safePositiveInt } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/transactions/summary",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (!from || !to) throw new ApiError("from and to are required", 400, "bad_request");
    if (!isISODate(from) || !isISODate(to))
      throw new ApiError("from and to must be YYYY-MM-DD", 400, "bad_request");
    const credentialIds = searchParams
      .getAll("credentialIds")
      .map((value) => safePositiveInt(value))
      .filter((value): value is number => value !== null);
    return getTransactionsSummary(client, workspace.workspaceId, from, to, {
      credentialIds: credentialIds.length > 0 ? credentialIds : undefined,
    });
  },
});
