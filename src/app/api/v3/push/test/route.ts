import { allowPushRate } from "@/server/v3/ops/push-limit";
import { defineRoute } from "@/server/v3/http/define-route";
import { sendPushToWorkspace } from "@/server/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COPY = {
  he: "התראות הדפדפן מופעלות.",
  en: "Browser notifications are working.",
  fr: "Les notifications du navigateur fonctionnent.",
  ru: "Уведомления браузера работают.",
} as const;

function requestLocale(request: Request): keyof typeof COPY {
  const cookie = request.headers.get("cookie") ?? "";
  const match = /(?:^|;\s*)NEXT_LOCALE=(he|en|ru|fr)(?:;|$)/.exec(cookie);
  if (match) return match[1] as keyof typeof COPY;
  const accept = (request.headers.get("accept-language") ?? "").toLowerCase();
  if (accept.includes("he") || accept.includes("iw")) return "he";
  if (accept.includes("ru")) return "ru";
  if (accept.includes("fr")) return "fr";
  return "en";
}

export const POST = defineRoute({
  route: "v3/push/test",
  method: "POST",
  roles: ["admin"],
  idempotent: false,
  handler: async ({ request, db, workspace }) => {
    // Each call notifies every stored browser; without a limit the button is a notification fan.
    const rate = await allowPushRate("test", db, workspace.workspaceId);
    if (!rate.allowed)
      return Response.json(
        { error: "Too many test notifications" },
        { status: 429, headers: { "retry-after": String(rate.retryAfterSeconds) } },
      );
    return sendPushToWorkspace(
      workspace.workspaceId,
      {
        title: "Penny",
        body: COPY[requestLocale(request)],
        url: "/v3",
        tag: "penny-push-test",
      },
      { ignoreQuietHours: true },
    );
  },
});
