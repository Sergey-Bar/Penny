import { getCategoryDetail } from "@penny/db";
import { isISODate } from "@penny/core/dates";
import { ApiError } from "@/server/lib/api-error";
import { safePositiveInt } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/categories/[id]/detail",
  method: "GET",
  handler: async ({ client, workspace, params, request }) => {
    const id = safePositiveInt(params.id);
    if (id === null) throw new ApiError("invalid id", 400, "bad_request");
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from") ?? undefined;
    const to = searchParams.get("to") ?? undefined;
    if ((from !== undefined && !isISODate(from)) || (to !== undefined && !isISODate(to)))
      throw new ApiError("from and to must be YYYY-MM-DD", 400, "bad_request");
    const detail = await getCategoryDetail(client, workspace.workspaceId, id, { from, to });
    if (!detail) throw new ApiError("not found", 404, "not_found");
    return detail;
  },
});
