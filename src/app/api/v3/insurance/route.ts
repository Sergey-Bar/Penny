import { listInsurancePolicies, upsertInsurancePolicy } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/insurance",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    policies: await listInsurancePolicies(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/insurance",
  method: "POST",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const item = (body as { item?: unknown } | null)?.item;
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new ApiError("item is required", 400, "bad_request");
    const id = await upsertInsurancePolicy(
      client,
      workspace.workspaceId,
      item as Record<string, unknown>,
    );
    if (id == null) throw new ApiError("invalid policy", 400, "bad_request");
    return { success: true, id };
  },
});
