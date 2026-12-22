import { createChildSupport, listChildSupport, type ChildSupportInput } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/household/child-support",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    arrangements: await listChildSupport(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/household/child-support",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new ApiError("invalid JSON", 400, "bad_request");
    const arrangement = await createChildSupport(
      client,
      workspace.workspaceId,
      body as unknown as ChildSupportInput,
    );
    if (!arrangement) throw new ApiError("invalid arrangement", 400, "bad_request");
    return arrangement;
  },
});
