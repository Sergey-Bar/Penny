import { accountantPackageCsv, businessRange } from "@/lib/business-export";
import { accountantPackage } from "@/server/v3/business";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** GET /api/v3/business/export?format=accountant — rows, VAT summary, reserve and document manifest. */
export const GET = defineRoute({
  route: "v3/business/export",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const url = new URL(request.url);
    const { from, to } = businessRange(url);
    if (from > to) throw new ApiError("from must be before to", 400, "bad_request");
    const pkg = await accountantPackage(client, workspace.workspaceId, from, to);
    if (url.searchParams.get("format") === "json") return pkg;

    return new Response(`\uFEFF${accountantPackageCsv(pkg)}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="penny-accountant-${from}-${to}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  },
});
