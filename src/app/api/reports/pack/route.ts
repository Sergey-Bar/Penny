import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { buildReportPack, listReportViews } from "@/server/finance/report-pack";
import { requireV3Database } from "@/server/v3/db";
import { packCsv, sectionCsv } from "@/lib/report-pack";
import { israelToday } from "@/server/lib/date-utils";

export const dynamic = "force-dynamic";

export const GET = handle("reports/pack", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const url = new URL(request.url);
  const year = israelToday().slice(0, 4);
  const from = url.searchParams.get("from") ?? `${year}-01-01`;
  const to = url.searchParams.get("to") ?? israelToday();
  const rawSections = url.searchParams.get("sections");
  const sections = rawSections ? rawSections.split(",").filter(Boolean) : undefined;
  const client = requireV3Database();
  const pack = await buildReportPack(
    workspaceId,
    {
      from,
      to,
      sections,
      locale: url.searchParams.get("locale") ?? undefined,
    },
    client,
  );
  const format = url.searchParams.get("format");
  if (format === "csv") {
    const sectionId = url.searchParams.get("section");
    if (sectionId) {
      const section = pack.sections.find((s) => s.id === sectionId);
      if (!section) return NextResponse.json({ error: "Unknown section" }, { status: 400 });
      return new NextResponse(`\uFEFF${sectionCsv(section)}`, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="penny-${section.id}-${pack.from}-${pack.to}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return new NextResponse(`\uFEFF${packCsv(pack)}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="penny-report-${pack.from}-${pack.to}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }
  return NextResponse.json({ ...pack, views: await listReportViews(workspaceId, client) });
});
