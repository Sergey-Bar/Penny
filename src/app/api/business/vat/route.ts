import { handle } from "@/server/lib/api-error";
import { isISODate } from "@penny/core/dates";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { businessDeadlines, estimateVat } from "@/server/business/vat";

export const dynamic = "force-dynamic";

/** GET /api/business/vat?from&to — the estimate and the next deadlines, with year and source. */
export const GET = handle("business/vat", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const q = new URL(request.url).searchParams;
  const rawFrom = q.get("from");
  const rawTo = q.get("to");
  const from = rawFrom && isISODate(rawFrom) ? rawFrom : undefined;
  const to = rawTo && isISODate(rawTo) ? rawTo : undefined;
  const [estimate, deadlines] = await Promise.all([
    estimateVat(workspaceId, { from, to }),
    businessDeadlines(workspaceId),
  ]);
  return NextResponse.json({
    estimate,
    deadlines,
  });
});
