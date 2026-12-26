import { z } from "zod";
import {
  listEntitlementApplications,
  listEntitlements,
  listFinanceMembers,
  listInsurancePolicies,
  listMemberFactGrants,
  listMemberFacts,
  listRecommendations,
} from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { decodeFactValue } from "@/server/v3/finance360/service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  memberId: z.string().regex(/^\d+$/).optional(),
});

/** Application-level JSON export of the Household 360 data (never a database engine dump). */
export const GET = defineRoute({
  route: "v3/finance360/exports",
  method: "GET",
  roles: ["admin"],
  query: querySchema,
  handler: async ({ client, workspace, query }) => {
    const members = await listFinanceMembers(client, workspace.workspaceId);
    const facts = await listMemberFacts(client, workspace.workspaceId);
    const grants = await listMemberFactGrants(client, workspace.workspaceId);
    return {
      format: "penny-finance360-export",
      version: 1,
      exportedAt: new Date().toISOString(),
      workspaceId: workspace.workspaceId,
      members,
      facts: facts.map((row) => ({
        memberId: row.memberId,
        key: row.factKey,
        valueType: row.valueType,
        value: row.sensitive ? null : decodeFactValue(row),
        sensitive: row.sensitive,
        source: row.source,
        confidence: row.confidence,
        updatedAt: row.updatedAt,
      })),
      grants,
      entitlements: await listEntitlements(client, workspace.workspaceId),
      applications: await listEntitlementApplications(client, workspace.workspaceId),
      policies: await listInsurancePolicies(client, workspace.workspaceId),
      recommendations: await listRecommendations(client, workspace.workspaceId),
      query: query.memberId ? { memberId: Number(query.memberId) } : null,
    };
  },
});
