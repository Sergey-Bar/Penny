import { createTaxLot, listTaxLots } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/tax/lots",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    lots: await listTaxLots(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/tax/lots",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const raw = body as Record<string, unknown> | null | undefined;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError("invalid JSON", 400, "bad_request");
    const lot = await createTaxLot(client, workspace.workspaceId, raw);
    if (!lot) throw new ApiError("invalid lot", 400, "bad_request");
    return lot;
  },
  status: 201,
  idempotent: true,
});
