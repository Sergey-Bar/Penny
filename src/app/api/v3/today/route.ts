import { israelToday, monthKey } from "@penny/core/dates";
import { getTodaySummary } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/today",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const url = new URL(request.url);
    const today = israelToday();
    const from = url.searchParams.get("from") ?? `${monthKey(today)}-01`;
    const to = url.searchParams.get("to") ?? today;
    return getTodaySummary(client, workspace.workspaceId, { from, to });
  },
});
