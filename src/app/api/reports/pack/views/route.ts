import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { deleteReportView, listReportViews, saveReportView } from "@/server/finance/report-pack";

export const dynamic = "force-dynamic";

export const GET = handle("reports/pack/views", async (request: Request) => {
  return NextResponse.json({ views: listReportViews(getWorkspaceIdFromRequest(request)) });
});

export const PUT = handle("reports/pack/views", async (request: Request) => {
  const body = await request.json().catch(() => null);
  try {
    const view = saveReportView(getWorkspaceIdFromRequest(request), body);
    return NextResponse.json({ view, views: listReportViews(getWorkspaceIdFromRequest(request)) });
  } catch (error) {
    return NextResponse.json(
      { error: domainMessage(error) ?? "Invalid report view" },
      { status: 400 },
    );
  }
});

export const DELETE = handle("reports/pack/views", async (request: Request) => {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  const ok = deleteReportView(getWorkspaceIdFromRequest(request), id);
  return ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
