import { z } from "zod";
import { getTrackerSpend, type TrackerDimension } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  dimension: z.enum(["category", "tag", "account", "payee"]),
  target: z.string().max(200).default(""),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const GET = defineRoute({
  route: "v3/trackers/spend",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => ({
    spent: await getTrackerSpend(
      client,
      workspace.workspaceId,
      query.from,
      query.to,
      query.dimension as TrackerDimension,
      query.target,
    ),
  }),
});
