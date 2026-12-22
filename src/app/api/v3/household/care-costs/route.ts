import { careSummary, createCareCost, listCareCosts, type CareCostInput } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/household/care-costs",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    costs: await listCareCosts(client, workspace.workspaceId),
    summary: await careSummary(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/household/care-costs",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new ApiError("invalid JSON", 400, "bad_request");
    const cost = await createCareCost(
      client,
      workspace.workspaceId,
      body as unknown as CareCostInput,
    );
    if (!cost) throw new ApiError("invalid care cost", 400, "bad_request");
    return cost;
  },
});
