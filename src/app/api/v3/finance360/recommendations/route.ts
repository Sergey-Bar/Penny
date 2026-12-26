import { z } from "zod";
import { listRecommendations } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { recommendationsForWorkspace, topActions } from "@/server/v3/finance360/service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(["open", "done", "snoozed", "dismissed"]).optional(),
  live: z.enum(["0", "1"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const GET = defineRoute({
  route: "v3/finance360/recommendations",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => {
    if (query.live === "1" || query.status === undefined) {
      const live = await recommendationsForWorkspace(client, workspace.workspaceId);
      const filtered = query.status ? live.filter((item) => item.status === query.status) : live;
      return {
        recommendations: query.status === "open" ? filtered : filtered.slice(0, query.limit ?? 100),
        topActions: topActions(live.filter((item) => item.status === "open")),
      };
    }
    return {
      recommendations: await listRecommendations(client, workspace.workspaceId, {
        status: query.status,
      }),
    };
  },
});

const postSchema = z.object({ action: z.literal("refresh") });

export const POST = defineRoute({
  route: "v3/finance360/recommendations",
  method: "POST",
  roles: ["admin", "editor"],
  body: postSchema,
  handler: async ({ client, workspace }) => {
    const recommendations = await recommendationsForWorkspace(client, workspace.workspaceId, {
      persist: true,
    });
    const stored = await listRecommendations(client, workspace.workspaceId, { status: "open" });
    return { generated: recommendations.length, recommendations: stored };
  },
});
