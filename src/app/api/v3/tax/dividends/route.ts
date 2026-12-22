import { createTaxDividend, listTaxDividends } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/tax/dividends",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    dividends: await listTaxDividends(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/tax/dividends",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const raw = body as Record<string, unknown> | null | undefined;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError("invalid JSON", 400, "bad_request");
    const dividend = await createTaxDividend(client, workspace.workspaceId, raw);
    if (!dividend) throw new ApiError("invalid dividend", 400, "bad_request");
    return dividend;
  },
  status: 201,
  idempotent: true,
});
