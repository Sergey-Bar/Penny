import { listTaxDividends, listTaxLots, listTaxSales, taxSummary } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/tax/summary",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    summary: await taxSummary(client, workspace.workspaceId),
    lots: await listTaxLots(client, workspace.workspaceId),
    sales: await listTaxSales(client, workspace.workspaceId),
    dividends: await listTaxDividends(client, workspace.workspaceId),
  }),
});
