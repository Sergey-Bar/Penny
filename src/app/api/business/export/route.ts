import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { accountantPackage } from "@/server/business/vat";
import { accountantPackageCsv, businessRange } from "@/lib/business-export";

export const dynamic = "force-dynamic";

/** GET /api/business/export?format=accountant — rows, VAT summary, reserve and document manifest. */
export const GET = handle("business/export", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const url = new URL(request.url);
  const { from, to } = businessRange(url);
  if (from > to) return NextResponse.json({ error: "from must be before to" }, { status: 400 });
  const pkg = await accountantPackage(workspaceId, from, to);
  if (url.searchParams.get("format") === "json") return NextResponse.json(pkg);

  return new Response(`\uFEFF${accountantPackageCsv(pkg)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="penny-accountant-${from}-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
