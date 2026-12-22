import { israelToday } from "@penny/core/dates";
import { getWellbeingHistory, recordWellbeing } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/wellbeing",
  method: "GET",
  handler: async ({ client, workspace }) => getWellbeingHistory(client, workspace.workspaceId),
});

/** Body: { answers: number[5] } — five answers 0-4, replacing today's entry. */
export const POST = defineRoute({
  route: "v3/wellbeing",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const answers = (body as { answers?: unknown } | null)?.answers;
    const history = Array.isArray(answers)
      ? await recordWellbeing(client, workspace.workspaceId, answers, israelToday())
      : null;
    if (!history) throw new ApiError("five answers 0-4 are required", 400, "bad_request");
    return history;
  },
});
