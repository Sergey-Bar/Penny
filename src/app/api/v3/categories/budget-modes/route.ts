import { NextResponse } from "next/server";
import { setBudgetModesBulk } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

/** Body: { budgetedIds } — every other expense category becomes tracking. */
export const PUT = defineRoute({
  route: "v3/categories/budget-modes",
  method: "PUT",
  handler: async ({ client, workspace, body }) => {
    const ids = (body as { budgetedIds?: unknown } | null)?.budgetedIds;
    if (
      !Array.isArray(ids) ||
      !ids.every((id) => typeof id === "number" && Number.isInteger(id) && id > 0)
    )
      throw new ApiError("budgetedIds must be an array of positive integers", 400, "bad_request");
    try {
      await setBudgetModesBulk(client, workspace.workspaceId, ids);
      return NextResponse.json({ success: true });
    } catch (error) {
      if (isNamedDomainError(error, "CategoryError"))
        throw new ApiError(error.message, 400, error.code);
      throw error;
    }
  },
});
