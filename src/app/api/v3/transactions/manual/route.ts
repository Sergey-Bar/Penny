import { z } from "zod";
import { createManualTransaction } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const manualTransactionSchema = z.object({
  accountNumber: z.string().trim().min(1).max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().trim().min(1).max(500),
  amount: z.string().min(1).max(40),
  kind: z.enum(["expense", "income"]),
  categoryId: z.number().int().positive().nullish(),
});

export const POST = defineRoute({
  route: "v3/transactions/manual",
  method: "POST",
  roles: ["admin", "editor"],
  body: manualTransactionSchema,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    return createManualTransaction(client, workspace.workspaceId, {
      accountNumber: body.accountNumber,
      date: body.date,
      description: body.description,
      amount: body.amount,
      kind: body.kind,
      categoryId: body.categoryId ?? null,
    });
  },
});
