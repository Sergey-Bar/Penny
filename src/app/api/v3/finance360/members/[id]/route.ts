import { z } from "zod";
import { deleteFinanceMember, getFinanceMember, updateFinanceMember } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { listMembersWithFacts } from "@/server/v3/finance360/service";
import { numericId, rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/finance360/members/[id]",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const id = numericId(params.id);
    const member = await getFinanceMember(client, workspace.workspaceId, id);
    if (!member) throw new ApiError("Member not found", 404, "not-found");
    const [detail] = await listMembersWithFacts(client, workspace.workspaceId, { memberId: id });
    return {
      member,
      facts: detail?.facts ?? {},
      grants: detail?.grants ?? [],
      playbooks: detail?.playbooks ?? [],
    };
  },
});

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  relationship: z
    .enum([
      "self",
      "partner",
      "spouse",
      "ex_partner",
      "child",
      "dependant",
      "parent",
      "sibling",
      "roommate",
      "caregiver",
      "other",
    ])
    .optional(),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  visibility: z.enum(["private", "shared", "summary", "caregiver"]).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const PATCH = defineRoute({
  route: "v3/finance360/members/[id]",
  method: "PATCH",
  roles: ["admin", "editor"],
  body: patchSchema,
  handler: async ({ client, workspace, params, body }) => {
    const id = numericId(params.id);
    try {
      const member = await updateFinanceMember(client, workspace.workspaceId, id, body);
      if (!member) throw new ApiError("Member not found", 404, "not-found");
      return member;
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});

export const DELETE = defineRoute({
  route: "v3/finance360/members/[id]",
  method: "DELETE",
  roles: ["admin", "editor"],
  handler: async ({ client, workspace, params }) => {
    const id = numericId(params.id);
    const deleted = await deleteFinanceMember(client, workspace.workspaceId, id);
    if (!deleted) throw new ApiError("Member not found", 404, "not-found");
    return { deleted: true };
  },
});
