import { allowPushRate } from "@/server/v3/ops/push-limit";
import { defineRoute } from "@/server/v3/http/define-route";
import { sendPushToWorkspace } from "@/server/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/push/test",
  method: "POST",
  roles: ["admin"],
  idempotent: false,
  handler: async ({ db, workspace }) => {
    // Each call notifies every stored browser; without a limit the button is a notification fan.
    const rate = await allowPushRate("test", db, workspace.workspaceId);
    if (!rate.allowed)
      return Response.json(
        { error: "Too many test notifications" },
        { status: 429, headers: { "retry-after": String(rate.retryAfterSeconds) } },
      );
    return sendPushToWorkspace(workspace.workspaceId, {
      title: "Penny",
      body: "התראות הדפדפן מופעלות.",
      url: "/v3",
      tag: "penny-push-test",
    });
  },
});
