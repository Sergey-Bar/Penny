import { z } from "zod";
import { createFinanceMember, listFinanceMembers } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { listMembersWithFacts } from "@/server/v3/finance360/service";
import { rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  include: z.enum(["summary", "facts"]).optional(),
  viewer: z.enum(["self", "partner", "caregiver", "advisor", "viewer"]).optional(),
});

export const GET = defineRoute({
  route: "v3/finance360/members",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => {
    if (query.include === "facts") {
      return {
        members: await listMembersWithFacts(client, workspace.workspaceId, {
          viewerRole: query.viewer,
        }),
      };
    }
    return { members: await listFinanceMembers(client, workspace.workspaceId) };
  },
});

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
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
  profileId: z.number().int().positive().nullable().optional(),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  visibility: z.enum(["private", "shared", "summary", "caregiver"]).optional(),
  source: z.string().trim().max(40).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const POST = defineRoute({
  route: "v3/finance360/members",
  method: "POST",
  roles: ["admin", "editor"],
  body: createSchema,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    try {
      return await createFinanceMember(client, workspace.workspaceId, body);
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});
