import { z } from "zod";
import { setTransactionCategory } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { parseExpectedVersion } from "@/server/v3/http/version";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.coerce.number().int().positive() });
const bodySchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  version: z.number().int().positive().optional(),
});

export const POST = defineRoute({
  route: "v3/transactions/[id]/category",
  method: "POST",
  roles: ["admin", "editor"],
  params: paramsSchema,
  body: bodySchema,
  handler: async ({ client, workspace, params, body, request }) => {
    const expectedVersion =
      parseExpectedVersion(request.headers.get("if-match")) ?? body.version ?? null;
    const updated =
      expectedVersion === null
        ? await setTransactionCategory(client, workspace.workspaceId, params.id, body.categoryId)
        : await setTransactionCategory(client, workspace.workspaceId, params.id, body.categoryId, {
            expectedVersion,
          });
    if (!updated) throw new ApiError("Unknown transaction or category", 404, "not_found");
    return { success: true };
  },
});
