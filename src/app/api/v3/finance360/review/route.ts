import { z } from "zod";
import { defineRoute } from "@/server/v3/http/define-route";
import {
  evaluateWorkspaceRights,
  protectionForWorkspace,
  recommendationsForWorkspace,
  topActions,
} from "@/server/v3/finance360/service";
import { computePlaybooksForWorkspace } from "@/server/v3/finance360/review";
import { numericId } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

const querySchema = z.object({ memberId: z.string().regex(/^\d+$/).optional() });

/** Printable 360 review pack for an accountant, pension adviser or insurance agent. */
export const GET = defineRoute({
  route: "v3/finance360/review",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => {
    const memberId =
      query.memberId === undefined ? undefined : numericId(query.memberId, "memberId");
    const rights = await evaluateWorkspaceRights(client, workspace.workspaceId, {
      memberId,
      persist: false,
    });
    const { report } = await protectionForWorkspace(client, workspace.workspaceId, { memberId });
    const recommendations = await recommendationsForWorkspace(client, workspace.workspaceId);
    return {
      generatedAt: new Date().toISOString(),
      workspaceId: workspace.workspaceId,
      rights,
      protection: report,
      playbooks: await computePlaybooksForWorkspace(client, workspace.workspaceId, memberId),
      topActions: topActions(recommendations.filter((item) => item.status === "open")),
      disclaimer:
        "Estimates only; this pack is not financial, legal or tax advice and does not determine eligibility.",
    };
  },
});
