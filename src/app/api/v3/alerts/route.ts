import { createPriceAlert, deletePriceAlert, listPriceAlerts } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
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
    const alert = await createPriceAlert(
      client,
      workspace.workspaceId,
      raw.symbol,
      raw.direction === "above" ? "above" : "below",
      Number(raw.price),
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
    const id = Number((body as { id?: unknown } | null)?.id);
    if (!Number.isSafeInteger(id)) throw new ApiError("id is required", 400, "bad_request");
    if (!(await deletePriceAlert(client, workspace.workspaceId, id)))
      throw new ApiError("not found", 404, "not_found");
    return { deleted: true };
  },
});
