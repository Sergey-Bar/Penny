import { getBusinessReport } from "@penny/db";
import { businessRange, businessReportCsv } from "@/lib/business-export";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** The business share of the ledger, as JSON or as a CSV for an accountant. */
export const GET = defineRoute({
  route: "v3/business",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const url = new URL(request.url);
    const { from, to } = businessRange(url);
    if (from > to) throw new ApiError("from must be before to", 400, "bad_request");

    const report = await getBusinessReport(client, workspace.workspaceId, from, to);
    if (url.searchParams.get("format") !== "csv") return report;

    return new Response(`\uFEFF${businessReportCsv(report)}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="penny-business-${from}-${to}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  },
});
