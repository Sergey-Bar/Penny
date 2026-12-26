import { z } from "zod";
import {
  bindAccountSource,
  deleteAccountSource,
  listAccountSources,
  setPrimarySource,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { numericId, rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

const querySchema = z.object({ accountId: z.string().regex(/^\d+$/).optional() });

export const GET = defineRoute({
  route: "v3/finance360/source-bindings",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => ({
    sources: await listAccountSources(
      client,
      workspace.workspaceId,
      query.accountId === undefined ? undefined : numericId(query.accountId, "accountId"),
    ),
  }),
});

const postSchema = z.object({
  accountId: z.number().int().positive(),
  connectionId: z.number().int().positive().nullable().optional(),
  externalAccountId: z.string().trim().min(1).max(200),
  engine: z.string().trim().max(80).nullable().optional(),
  source: z.string().trim().min(1).max(60),
  primaryTransactionSource: z.boolean().optional(),
  primaryBalanceSource: z.boolean().optional(),
  priority: z.number().int().min(-1000).max(1000).optional(),
  lastAsOf: z.string().datetime().nullable().optional(),
  conflictState: z.enum(["none", "different", "restated", "resolved"]).optional(),
});

export const POST = defineRoute({
  route: "v3/finance360/source-bindings",
  method: "POST",
  roles: ["admin", "editor"],
  body: postSchema,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    try {
      return await bindAccountSource(client, workspace.workspaceId, body);
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});

const patchSchema = z.object({
  accountId: z.number().int().positive(),
  sourceId: z.number().int().positive(),
  kind: z.enum(["transactions", "balances"]),
});

export const PATCH = defineRoute({
  route: "v3/finance360/source-bindings",
  method: "PATCH",
  roles: ["admin", "editor"],
  body: patchSchema,
  handler: async ({ client, workspace, body }) => {
    try {
      return await setPrimarySource(
        client,
        workspace.workspaceId,
        body.accountId,
        body.sourceId,
        body.kind,
      );
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});

const deleteQuerySchema = z.object({ id: z.string().regex(/^\d+$/) });

export const DELETE = defineRoute({
  route: "v3/finance360/source-bindings",
  method: "DELETE",
  roles: ["admin", "editor"],
  query: deleteQuerySchema,
  handler: async ({ client, workspace, query }) => {
    const removed = await deleteAccountSource(client, workspace.workspaceId, numericId(query.id));
    if (!removed) throw new ApiError("Source binding not found", 404, "not-found");
    return { deleted: true };
  },
});
