import { z } from "zod";
import { listRecommendations, setRecommendationStatus } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { numericId } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/finance360/recommendations/[id]",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const id = numericId(params.id);
    const rows = await listRecommendations(client, workspace.workspaceId);
    const hit = rows.find((row) => row.id === id);
    if (!hit) throw new ApiError("Recommendation not found", 404, "not-found");
    return hit;
  },
});

const patchSchema = z.object({
  status: z.enum(["open", "done", "snoozed", "dismissed"]),
  snoozedUntil: z.string().datetime().nullable().optional(),
});

export const PATCH = defineRoute({
  route: "v3/finance360/recommendations/[id]",
  method: "PATCH",
  roles: ["admin", "editor"],
  body: patchSchema,
  handler: async ({ client, workspace, params, body }) => {
    const id = numericId(params.id);
    const updated = await setRecommendationStatus(client, workspace.workspaceId, id, body);
    if (!updated) throw new ApiError("Recommendation not found", 404, "not-found");
    return updated;
  },
});
