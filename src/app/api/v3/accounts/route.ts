import { z } from "zod";
import { createAccount, listAccounts } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/accounts",
  method: "GET",
  handler: async ({ client, workspace }) => listAccounts(client, workspace.workspaceId),
});

const createAccountSchema = z.object({
  label: z.string().trim().min(1).max(120),
  kind: z.enum(["bank", "card", "other"]).default("bank"),
  currency: z.string().trim().optional(),
  number: z.string().trim().optional(),
});

export const POST = defineRoute({
  route: "v3/accounts",
  method: "POST",
  roles: ["admin", "editor"],
  body: createAccountSchema,
  status: 201,
  handler: async ({ client, workspace, body }) =>
    createAccount(client, workspace.workspaceId, {
      label: body.label,
      kind: body.kind,
      currency: body.currency,
      number: body.number,
    }),
});
