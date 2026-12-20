import { deletePushSubscription, savePushSubscription } from "@penny/db";
import { isAllowedPushEndpoint } from "@/lib/push-endpoint";
import { allowPushRate } from "@/server/v3/ops/push-limit";
import { defineRoute } from "@/server/v3/http/define-route";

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

function tooManyRequests(error: string, retryAfterSeconds = 600): Response {
  return Response.json(
    { error },
    { status: 429, headers: { "retry-after": String(retryAfterSeconds) } },
  );
}

export const POST = defineRoute({
  route: "v3/push/subscribe",
  method: "POST",
  handler: async ({ client, db, workspace, body, request }) => {
    const rate = await allowPushRate("subscribe", db, workspace.workspaceId);
    if (!rate.allowed)
      return tooManyRequests("Too many subscription requests", rate.retryAfterSeconds);
    const subscription = subscriptionFrom(
      (body && typeof body === "object" ? body : {}) as SubscriptionBody,
    );
    if (!subscription) return Response.json({ error: "Invalid subscription" }, { status: 400 });
    const saved = await savePushSubscription(client, workspace.workspaceId, {
      ...subscription,
      userAgent: request.headers.get("user-agent"),
    });
    if (!saved) return tooManyRequests("Too many push subscriptions for this workspace");
    return { ok: true };
  },
});

export const DELETE = defineRoute({
  route: "v3/push/subscribe",
  method: "DELETE",
  handler: async ({ client, workspace, body }) => {
    const endpoint = (body as SubscriptionBody | null)?.endpoint;
    if (typeof endpoint !== "string" || !endpoint)
      return Response.json({ error: "Invalid endpoint" }, { status: 400 });
    await deletePushSubscription(client, workspace.workspaceId, endpoint);
    return { ok: true };
  },
});
