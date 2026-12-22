import { listTaxSales, sellTaxLots } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/tax/sales",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    sales: await listTaxSales(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/tax/sales",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const raw = body as Record<string, unknown> | null | undefined;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError("invalid JSON", 400, "bad_request");
    const result = await sellTaxLots(client, workspace.workspaceId, raw);
    if (!result) throw new ApiError("invalid sale", 400, "bad_request");
    return result;
  },
  status: 201,
  idempotent: true,
});
