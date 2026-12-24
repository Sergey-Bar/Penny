import { israelToday, monthKey } from "@penny/core/dates";
import { createBudget } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { safePositiveInt } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/plan/budget",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const input = body as {
      categoryId?: unknown;
      monthlyAmount?: unknown;
      period?: unknown;
    } | null;
    const categoryId = safePositiveInt(input?.categoryId);
    if (categoryId == null || typeof input?.monthlyAmount !== "string") {
      throw new ApiError("categoryId and monthlyAmount are required", 400, "bad_request");
    }
    return createBudget(client, workspace.workspaceId, {
      categoryId,
      monthlyAmount: input.monthlyAmount,
      period: typeof input.period === "string" ? input.period : monthKey(israelToday()),
    });
  },
  status: 201,
});
