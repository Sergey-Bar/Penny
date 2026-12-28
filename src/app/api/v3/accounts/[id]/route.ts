import { z } from "zod";
import { renameTransactionCard } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { positiveIdParamsSchema } from "@/server/v3/http/id-params";

export const dynamic = "force-dynamic";

const nicknameSchema = z
  .string()
  .max(40)
  .refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value), "invalid characters")
  .refine((value) => value.replace(/[^\p{Nd}]/gu, "").length < 12, "too many digits");

const bodySchema = z
  .object({
    nickname: nicknameSchema,
    previousNickname: z.string(),
  })
  .strict();

export const PATCH = defineRoute({
  route: "v3/accounts/[id]",
  method: "PATCH",
  roles: ["admin", "editor"],
  params: positiveIdParamsSchema,
  body: bodySchema,
  handler: async ({ client, workspace, params, body }) => {
    await renameTransactionCard(
      client,
      workspace.workspaceId,
      params.id,
      body.nickname.trim(),
      body.previousNickname,
    );
    return { success: true };
  },
});
