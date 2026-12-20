import { z } from "zod";
import { createGoal } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const createGoalSchema = z.object({
  name: z.string().trim().min(1).max(200),
  targetAmount: z.string().min(1).max(40),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export const POST = defineRoute({
  route: "v3/goals",
  method: "POST",
  roles: ["admin", "editor"],
  body: createGoalSchema,
  status: 201,
  handler: async ({ client, workspace, body }) =>
    createGoal(client, workspace.workspaceId, {
      name: body.name,
      targetAmount: body.targetAmount,
      targetDate: body.targetDate ?? null,
    }),
});
