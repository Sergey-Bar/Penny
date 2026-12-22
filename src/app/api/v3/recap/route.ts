import { israelToday } from "@penny/core/dates";
import { getRecap } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/recap",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const params = new URL(request.url).searchParams;
    const month = params.get("month") ?? undefined;
    const year = params.get("year") ?? undefined;
    if ((month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) || (year && !/^\d{4}$/.test(year))) {
      throw new ApiError("invalid month or year", 400, "bad_request");
    }
    return getRecap(client, workspace.workspaceId, { today: israelToday(), month, year });
  },
});
