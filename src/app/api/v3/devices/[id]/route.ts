import { revokeWorkspaceDevice } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const DELETE = defineRoute({
  route: "v3/devices/[id]",
  method: "DELETE",
  roles: ["admin"],
  requireIdempotencyKey: false,
  handler: async ({ client, workspace, params, request }) => {
    const result = await revokeWorkspaceDevice(
      client,
      workspace.workspaceId,
      params.id,
      request.headers.get("x-penny-user"),
    );
    if (result === "invalid") throw new ApiError("invalid device id", 400, "bad_request");
    if (result === "not_found") throw new ApiError("Unknown device", 404, "not_found");
    return { success: true };
  },
});
