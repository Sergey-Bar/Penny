import { underPushRateLimit } from "@/lib/push-rate-limit";
import { defineRoute } from "@/server/v3/http/define-route";
import { sendPushToWorkspace } from "@/server/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/push/test",
  method: "POST",
  roles: ["admin"],
  idempotent: false,
  handler: async ({ workspace }) => {
    // Each call notifies every stored browser; without a limit the button is a notification fan.
    if (!underPushRateLimit("test", workspace.workspaceId))
      return Response.json(
        { error: "Too many test notifications" },
        { status: 429, headers: { "retry-after": "600" } },
      );
    return sendPushToWorkspace(workspace.workspaceId, {
      title: "Penny",
      body: "התראות הדפדפן מופעלות.",
      url: "/v3",
      tag: "penny-push-test",
    });
  },
});
