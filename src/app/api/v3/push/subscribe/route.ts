import { deletePushSubscription, savePushSubscription } from "@penny/db";
import { isAllowedPushEndpoint } from "@/lib/push-endpoint";
import { underPushRateLimit } from "@/lib/push-rate-limit";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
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
  if (!isAllowedPushEndpoint(endpoint) || !p256dh || !auth) return null;
  if (p256dh.length > 512 || auth.length > 512) return null;
  return { endpoint, p256dh, auth };
}

function tooManyRequests(error: string): Response {
  return Response.json({ error }, { status: 429, headers: { "retry-after": "600" } });
}

export const POST = defineLegacyRoute("v3/push/subscribe", async (request: Request) => {
  const db = v3Database();
  if (!db) return Response.json({ error: "PENNY_DATABASE_URL is not set" }, { status: 503 });
  const workspaceId = v3WorkspaceId(request);
  if (!underPushRateLimit("subscribe", workspaceId))
    return tooManyRequests("Too many subscription requests");
  const body = (await request.json().catch(() => ({}))) as SubscriptionBody;
  const subscription = subscriptionFrom(body);
  if (!subscription) return Response.json({ error: "Invalid subscription" }, { status: 400 });
  const saved = await savePushSubscription(db, workspaceId, {
    ...subscription,
    userAgent: request.headers.get("user-agent"),
  });
  if (!saved) return tooManyRequests("Too many push subscriptions for this workspace");
  return Response.json({ ok: true });
});

export const DELETE = defineLegacyRoute("v3/push/subscribe", async (request: Request) => {
  const db = v3Database();
  if (!db) return Response.json({ error: "PENNY_DATABASE_URL is not set" }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as SubscriptionBody;
  if (typeof body.endpoint !== "string" || !body.endpoint)
    return Response.json({ error: "Invalid endpoint" }, { status: 400 });
  await deletePushSubscription(db, v3WorkspaceId(request), body.endpoint);
  return Response.json({ ok: true });
});
