import { deletePushSubscription, savePushSubscription } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SubscriptionBody {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
}

function subscriptionFrom(body: SubscriptionBody) {
  const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
  const p256dh = typeof body.keys?.p256dh === "string" ? body.keys.p256dh.trim() : "";
  const auth = typeof body.keys?.auth === "string" ? body.keys.auth.trim() : "";
  if (!endpoint.startsWith("https://") || endpoint.length > 2048 || !p256dh || !auth) return null;
  return { endpoint, p256dh, auth };
}

export const POST = handle("v3/push/subscribe", async (request: Request) => {
  const db = v3Database();
  if (!db) return Response.json({ error: "PENNY_DATABASE_URL is not set" }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as SubscriptionBody;
  const subscription = subscriptionFrom(body);
  if (!subscription) return Response.json({ error: "Invalid subscription" }, { status: 400 });
  await savePushSubscription(db, v3WorkspaceId(request), {
    ...subscription,
    userAgent: request.headers.get("user-agent"),
  });
  return Response.json({ ok: true });
});

export const DELETE = handle("v3/push/subscribe", async (request: Request) => {
  const db = v3Database();
  if (!db) return Response.json({ error: "PENNY_DATABASE_URL is not set" }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as SubscriptionBody;
  if (typeof body.endpoint !== "string" || !body.endpoint)
    return Response.json({ error: "Invalid endpoint" }, { status: 400 });
  await deletePushSubscription(db, v3WorkspaceId(request), body.endpoint);
  return Response.json({ ok: true });
});
