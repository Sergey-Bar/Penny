import { z } from "zod";
import { setTransactionCategory } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { parseExpectedVersion } from "@/server/v3/http/version";
import { positiveIdParamsSchema } from "@/server/v3/http/id-params";

export const dynamic = "force-dynamic";

const paramsSchema = positiveIdParamsSchema;
const positiveInt = z.preprocess(
  (value) => {
    if (typeof value === "number") return value;
    if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value.trim());
    return Number.NaN;
  },
  z
    .number()
    .int()
    .positive()
    .refine((value) => Number.isSafeInteger(value), "invalid id"),
);
const bodySchema = z.object({
  categoryId: positiveInt,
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
