import { z } from "zod";
import { deleteMemberFactGrant, listMemberFactGrants, setMemberFactGrant } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { numericId, rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

const querySchema = z.object({ memberId: z.string().regex(/^\d+$/).optional() });

export const GET = defineRoute({
  route: "v3/finance360/visibility",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => ({
    grants: await listMemberFactGrants(
      client,
      workspace.workspaceId,
      query.memberId === undefined ? undefined : numericId(query.memberId, "memberId"),
    ),
  }),
});

const putSchema = z.object({
  memberId: z.number().int().positive(),
  factKey: z.string().trim().max(80).nullable().optional(),
  granteeRole: z.enum(["partner", "caregiver", "advisor", "editor", "viewer"]),
  access: z.enum(["full", "summary"]),
});

export const PUT = defineRoute({
  route: "v3/finance360/visibility",
  method: "PUT",
  roles: ["admin", "editor"],
  body: putSchema,
  handler: async ({ client, workspace, body }) => {
    try {
      return await setMemberFactGrant(client, workspace.workspaceId, body);
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});

const deleteQuerySchema = z.object({ id: z.string().regex(/^\d+$/) });

export const DELETE = defineRoute({
  route: "v3/finance360/visibility",
  method: "DELETE",
  roles: ["admin", "editor"],
  query: deleteQuerySchema,
  handler: async ({ client, workspace, query }) => {
    const removed = await deleteMemberFactGrant(client, workspace.workspaceId, numericId(query.id));
    if (!removed) throw new ApiError("Grant not found", 404, "not-found");
    return { deleted: true };
  },
});
