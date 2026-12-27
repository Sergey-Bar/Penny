import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import { deleteReportView, listReportViews, saveReportView } from "@/server/finance/report-pack";

export const dynamic = "force-dynamic";

export const GET = handle("reports/pack/views", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const client = requireV3Database();
  return NextResponse.json({ views: await listReportViews(workspaceId, client) });
});

export const PUT = handle("reports/pack/views", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = await request.json().catch(() => null);
  try {
    const client = requireV3Database();
    const view = await saveReportView(workspaceId, body, client);
    return NextResponse.json({ view, views: await listReportViews(workspaceId, client) });
  } catch (error) {
    return NextResponse.json(
      { error: domainMessage(error) ?? "Invalid report view" },
      { status: 400 },
    );
  }
});

export const DELETE = handle("reports/pack/views", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  const client = requireV3Database();
  const ok = await deleteReportView(workspaceId, id, client);
  return ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
