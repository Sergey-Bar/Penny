import { createPriceAlert, deletePriceAlert, listPriceAlerts } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { finiteNumber, safePositiveInt } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/alerts",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    alerts: await listPriceAlerts(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/alerts",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as { symbol?: unknown; direction?: unknown; price?: unknown };
    if (typeof raw.symbol !== "string" || typeof raw.direction !== "string")
      throw new ApiError("symbol and direction are required", 400, "bad_request");
    if (raw.direction !== "above" && raw.direction !== "below")
      throw new ApiError("direction must be above or below", 400, "bad_request");
    const price = finiteNumber(raw.price);
    if (price == null || price <= 0)
      throw new ApiError("price must be positive", 400, "bad_request");
    const alert = await createPriceAlert(
      client,
      workspace.workspaceId,
      raw.symbol,
      raw.direction,
      price,
    );
    if (!alert) throw new ApiError("invalid alert", 400, "bad_request");
    return { alert };
  },
});

export const DELETE = defineRoute({
  route: "v3/alerts",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const id = safePositiveInt((body as { id?: unknown } | null)?.id);
    if (id == null) throw new ApiError("id is required", 400, "bad_request");
    if (!(await deletePriceAlert(client, workspace.workspaceId, id)))
      throw new ApiError("not found", 404, "not_found");
    return { deleted: true };
  },
});
