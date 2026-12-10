import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { listTaxDividends, listTaxLots, listTaxSales, taxSummary } from "@/server/tax/center";

export const dynamic = "force-dynamic";

export const GET = handle("tax/summary", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({
    summary: taxSummary(workspaceId),
    lots: listTaxLots(workspaceId),
    sales: listTaxSales(workspaceId),
    dividends: listTaxDividends(workspaceId),
  });
});
