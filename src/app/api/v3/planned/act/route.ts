import { israelToday } from "@penny/core/dates";
import {
  linkPlannedItem,
  matchPlanned,
  rejectPlannedCandidate,
  unlinkPlannedItem,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { safePositiveInt } from "@/server/lib/api-input";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

const ITEM_ACTIONS = new Set(["link", "reject", "unlink"]);

const bad = (error: string): never => {
  throw new ApiError(error, 400, "bad_request");
};

/**
 * Body: { action, itemId?, txnId? }.
 * "match" runs automatic matching, "link" takes a candidate the user picked, "reject" hides one
 * candidate, "unlink" undoes a match.
 */
export const POST = defineRoute({
  route: "v3/planned/act",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const input = body as { action?: unknown; itemId?: unknown; txnId?: unknown } | null;
    const action = input?.action;
    const itemId = input?.itemId == null ? null : safePositiveInt(input.itemId);
    const txnId = input?.txnId == null ? null : safePositiveInt(input.txnId);
    try {
      if (action === "match")
        return matchPlanned(client, workspace.workspaceId, { today: israelToday() });
      if (!ITEM_ACTIONS.has(String(action))) return bad("unknown action");
      if (itemId == null) return bad("invalid item");
      if (action === "unlink") {
        const done = await unlinkPlannedItem(client, workspace.workspaceId, itemId);
        if (!done) throw new ApiError("not found", 404, "not-found");
        return { success: true };
      }
      if (txnId == null) return bad("invalid transaction");
      const done =
        action === "link"
          ? await linkPlannedItem(client, workspace.workspaceId, itemId, txnId)
          : await rejectPlannedCandidate(client, workspace.workspaceId, itemId, txnId);
      if (!done) throw new ApiError("not found", 404, "not-found");
      return { success: true };
    } catch (error) {
      if (isNamedDomainError(error, "PlannedError"))
        throw new ApiError(error.code, error.code === "not-found" ? 404 : 400, error.code);
      throw error;
    }
  },
});
