import { israelToday } from "@penny/core/dates";
import { getPlannedPayload, savePlannedItem } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { finiteNumber } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError } from "@/server/v3/http/errors";
import { parsePlannedInput } from "@/server/lib/planned-input";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/planned",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const raw = new URL(request.url).searchParams.get("billingDay") ?? process.env.CARD_BILLING_DAY;
    const parsed = raw == null ? null : finiteNumber(raw);
    const billingDay =
      parsed != null && Number.isInteger(parsed) && parsed >= 1 && parsed <= 31 ? parsed : 10;
    return getPlannedPayload(client, workspace.workspaceId, {
      today: israelToday(),
      billingDay,
    });
  },
});

/** Body: { item }. Creates a planned expense, or updates it when item.id is set. */
export const POST = defineRoute({
  route: "v3/planned",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const parsed = parsePlannedInput((body as { item?: unknown } | null)?.item);
    if (typeof parsed === "string") throw new ApiError(parsed, 400, "bad_request");
    try {
      const id = await savePlannedItem(client, workspace.workspaceId, parsed);
      return { success: true, id };
    } catch (error) {
      if (isNamedDomainError(error, "PlannedError"))
        throw new ApiError(error.code, error.code === "not-found" ? 404 : 400, error.code);
      throw error;
    }
  },
});
