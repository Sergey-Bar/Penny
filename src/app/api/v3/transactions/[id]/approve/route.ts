import { z } from "zod";
import { setTransactionReviewed } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { parseExpectedVersion } from "@/server/v3/http/version";
import { positiveIdParamsSchema } from "@/server/v3/http/id-params";

export const dynamic = "force-dynamic";

const paramsSchema = positiveIdParamsSchema;
const bodySchema = z.object({
  approved: z.boolean(),
  version: z.number().int().positive().optional(),
});

export const POST = defineRoute({
  route: "v3/transactions/[id]/approve",
  method: "POST",
  roles: ["admin", "editor"],
  params: paramsSchema,
  body: bodySchema,
  handler: async ({ client, workspace, params, body, request }) => {
    const expectedVersion =
      parseExpectedVersion(request.headers.get("if-match")) ?? body.version ?? null;
    const updated =
      expectedVersion === null
        ? await setTransactionReviewed(client, workspace.workspaceId, params.id, body.approved)
        : await setTransactionReviewed(client, workspace.workspaceId, params.id, body.approved, {
            expectedVersion,
          });
    if (!updated) throw new ApiError("Unknown transaction", 404, "not_found");
    return { success: true };
  },
});
