import { underPushRateLimit } from "@/lib/push-rate-limit";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { sendPushToWorkspace } from "@/server/push";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = defineLegacyRoute("v3/push/test", async (request: Request) => {
  if (!v3Database())
    return Response.json({ error: "PENNY_DATABASE_URL is not set" }, { status: 503 });
  const workspaceId = v3WorkspaceId(request);
  // Each call notifies every stored browser; without a limit the button is a notification fan.
  if (!underPushRateLimit("test", workspaceId))
    return Response.json(
      { error: "Too many test notifications" },
      { status: 429, headers: { "retry-after": "600" } },
    );
  const result = await sendPushToWorkspace(workspaceId, {
    title: "Penny",
    body: "התראות הדפדפן מופעלות.",
    url: "/v3",
    tag: "penny-push-test",
  });
  return Response.json(result);
});
