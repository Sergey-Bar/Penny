import { listWorkspaceDevices, pairWorkspaceDevice } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/devices",
  method: "GET",
  roles: ["admin"],
  handler: async ({ client, workspace }) => ({
    devices: await listWorkspaceDevices(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/devices",
  method: "POST",
  roles: ["admin"],
  requireIdempotencyKey: false,
  handler: async ({ client, workspace, body, request }) => {
    const paired = await pairWorkspaceDevice(
      client,
      workspace.workspaceId,
      body,
      request.headers.get("x-penny-user"),
    );
    if (!paired.ok)
      throw new ApiError("name and a valid platform are required", 400, "bad_request");
    return { deviceId: paired.deviceId, token: paired.token, expiresAt: paired.expiresAt };
  },
});
