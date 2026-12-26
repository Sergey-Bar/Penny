import { isISODate, israelToday, monthKey } from "@penny/core/dates";
import { getTodaySummary } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/today",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const url = new URL(request.url);
    const today = israelToday();
    const rawFrom = url.searchParams.get("from");
    const rawTo = url.searchParams.get("to");
    if ((rawFrom !== null && !isISODate(rawFrom)) || (rawTo !== null && !isISODate(rawTo)))
      throw new ApiError("from and to must be YYYY-MM-DD", 400, "bad_request");
    const from = rawFrom ?? `${monthKey(today)}-01`;
    const to = rawTo ?? today;
    return getTodaySummary(client, workspace.workspaceId, { from, to });
  },
});
