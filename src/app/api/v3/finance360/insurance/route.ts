import { z } from "zod";
import { defineRoute } from "@/server/v3/http/define-route";
import { protectionForWorkspace } from "@/server/v3/finance360/service";
import { numericId } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  memberId: z.string().regex(/^\d+$/).optional(),
  householdIncomeMonthly: z.coerce.number().nonnegative().optional(),
  liquidSavings: z.coerce.number().nonnegative().optional(),
});

export const GET = defineRoute({
  route: "v3/finance360/insurance",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => {
    const { report, members } = await protectionForWorkspace(client, workspace.workspaceId, {
      memberId: query.memberId === undefined ? undefined : numericId(query.memberId, "memberId"),
      householdIncomeMonthly: query.householdIncomeMonthly,
      liquidSavings: query.liquidSavings,
    });
    return {
      members: members.map((member) => ({ id: member.id, name: member.name })),
      coverage: report.members,
      overlaps: report.overlaps,
      informational: report.informational,
      missingFacts: report.missingFacts,
      affordability: report.affordability ?? null,
    };
  },
});
