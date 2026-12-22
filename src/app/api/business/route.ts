import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getBusinessReport } from "@/server/db/queries/business";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { businessRange, businessReportCsv } from "@/lib/business-export";

/** The business share of the ledger, as JSON or as a CSV for an accountant. */
export const GET = handle("business", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const url = new URL(request.url);
  const { from, to } = businessRange(url);
  if (from > to) return NextResponse.json({ error: "from must be before to" }, { status: 400 });

  const report = getBusinessReport(workspaceId, from, to);
  if (url.searchParams.get("format") !== "csv") return NextResponse.json(report);

  return new Response(`\uFEFF${businessReportCsv(report)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="penny-business-${from}-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
