import { addCreditScore, listCreditScores } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/credit-scores",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    scores: await listCreditScores(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/credit-scores",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    const score = await addCreditScore(
      client,
      workspace.workspaceId,
      (body ?? {}) as Record<string, unknown>,
    );
    if (!score)
      throw new ApiError(
        "a date and a whole score from 0 to 1000 are required",
        400,
        "bad_request",
      );
    return score;
  },
});
