import { z } from "zod";
import { isISODate } from "@penny/core/dates";
import { getTrackerSpend, type TrackerDimension } from "@penny/db";
import { viewerHiddenRows } from "@/server/lib/account-privacy";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  dimension: z.enum(["category", "tag", "account", "payee"]),
  target: z.string().max(200).default(""),
  from: z.string().refine(isISODate, "expected YYYY-MM-DD"),
  to: z.string().refine(isISODate, "expected YYYY-MM-DD"),
});

export const GET = defineRoute({
  route: "v3/trackers/spend",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query, request }) => ({
    spent: await getTrackerSpend(
      client,
      workspace.workspaceId,
      query.from,
      query.to,
      query.dimension as TrackerDimension,
      query.target,
      await viewerHiddenRows(request, Number(workspace.workspaceId)),
    ),
  }),
});
