import { handle } from "@/server/lib/api-error";
import { sendPushToWorkspace } from "@/server/push";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = handle("v3/push/test", async (request: Request) => {
  if (!v3Database())
    return Response.json({ error: "PENNY_DATABASE_URL is not set" }, { status: 503 });
  const result = await sendPushToWorkspace(v3WorkspaceId(request), {
    title: "Penny",
    body: "התראות הדפדפן מופעלות.",
    url: "/v3",
    tag: "penny-push-test",
  });
  return Response.json(result);
});
