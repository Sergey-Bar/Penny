import { getCategoryDetail } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const GET = defineRoute({
  route: "v3/categories/[id]/detail",
  method: "GET",
  handler: async ({ client, workspace, params, request }) => {
    const id = Number(params.id);
    if (!Number.isFinite(id)) throw new ApiError("invalid id", 400, "bad_request");
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from") ?? undefined;
    const to = searchParams.get("to") ?? undefined;
    if ((from !== undefined && !ISO_DATE.test(from)) || (to !== undefined && !ISO_DATE.test(to)))
      throw new ApiError("from and to must be YYYY-MM-DD", 400, "bad_request");
    const detail = await getCategoryDetail(client, workspace.workspaceId, id, { from, to });
    if (!detail) throw new ApiError("not found", 404, "not_found");
    return detail;
  },
});
