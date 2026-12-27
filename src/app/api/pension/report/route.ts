import { handle, readJson } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { parsePensionReport } from "@/lib/pension-report";
import { parseClearingHouseCsv, parseClearingHouseJson } from "@/lib/pension-clearing";
import { importPensionReport, listPensionReports } from "@/server/pension/report";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

export const dynamic = "force-dynamic";

export const GET = handle("pension/report", async (request: Request) => {
  return NextResponse.json({
    reports: await listPensionReports(getWorkspaceIdFromRequest(request)),
  });
});

/**
 * Body: the extracted report itself (docs/pension-report.md). Its products become assets with a
 * snapshot on the report date, its insurance becomes policies, and the header is kept in
 * pension_reports. A second import of the same report updates in place.
 */
export const POST = handle("pension/report", async (request: Request) => {
  let body: unknown;
  try {
    body = await readJson(request);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  // A clearing-house upload is sent as { clearingHouseCsv } or { clearingHouse: {...} }; both map to
  // the same report shape, so the importer only has one path. The agent-report JSON stays as before.
  const clearingCsv =
    body && typeof body === "object" && "clearingHouseCsv" in body
      ? (body as { clearingHouseCsv?: unknown }).clearingHouseCsv
      : undefined;
  const clearingJson =
    body && typeof body === "object" && "clearingHouse" in body
      ? (body as { clearingHouse?: unknown }).clearingHouse
      : undefined;
  const report =
    typeof clearingCsv === "string"
      ? parseClearingHouseCsv(clearingCsv)
      : clearingJson !== undefined
        ? parseClearingHouseJson(clearingJson)
        : parsePensionReport(body);
  if (typeof report === "string") return NextResponse.json({ error: report }, { status: 400 });
  return NextResponse.json(await importPensionReport(getWorkspaceIdFromRequest(request), report));
});
