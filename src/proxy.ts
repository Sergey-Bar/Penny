import { NextResponse, type NextRequest } from "next/server";
import {
  accessEnabled,
  currentUser,
  membership,
  defaultWorkspace,
  allowedMemberRoute,
} from "@/server/lib/user-access";
import { isAllowedHost, allowedHostsFromEnv } from "@/lib/host-guard";
import { hasLiveSession, isLockEnabled, SESSION_COOKIE, touchSession } from "@/server/lib/app-lock";
import { isLanEnabled } from "@/server/lib/lan-access";
import { getRemoteAccess, isRemoteHost } from "@/server/remote-access/config";
import { TAILSCALE_SERVE_MARKER } from "@/lib/remote-access";
import { remoteAccessCheck } from "@/server/remote-access";
import { isMcpToken, MCP_TOKEN_HEADER } from "@/server/lib/mcp-token";
import { DEMO_BLOCKED_MESSAGE, isReadOnlyDemo } from "@/server/demo/mode";
import { contentSecurityPolicy } from "@/lib/csp";
import { MAX_BACKUP_UPLOAD_BYTES } from "@/lib/backup-limits";

/**
 * Same-origin enforcement for mutating API requests.
 *
 * Penny runs on 127.0.0.1 only, but any webpage you visit can fire a POST
 * to http://127.0.0.1:3000/api/sync from inside your browser. This
 * middleware rejects state-changing requests whose Origin or Referer
 * isn't the app itself, so a malicious tab can't trick your localhost
 * into syncing, deleting integrations, or applying categorizations.
 */

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const DEFAULT_API_BODY_BYTES = 16 * 1024 * 1024;
const API_BODY_BYTES: [RegExp, number][] = [
  [/^\/api\/backup\/restore$/, MAX_BACKUP_UPLOAD_BYTES],
  [/^\/api\/v3\/backup\/restore$/, MAX_BACKUP_UPLOAD_BYTES],
  [/^\/api\/insurance\/[^/]+\/documents$/, 41 * 1024 * 1024],
  [/^\/api\/transactions\/[^/]+\/receipts$/, 41 * 1024 * 1024],
  [/^\/api\/vault$/, 41 * 1024 * 1024],
  [/^\/api\/integrations\/[^/]+\/wise-statement$/, 2 * 1024 * 1024],
  [/^\/api\/import\/(parse|inbox|document)$/, 17 * 1024 * 1024],
];
const apiBodyLimit = (path: string): number =>
  API_BODY_BYTES.find(([pattern]) => pattern.test(path))?.[1] ?? DEFAULT_API_BODY_BYTES;
// GET routes with side effects: the Ollama model list makes the server fetch a URL (and may start
// Ollama), and the markets route marks price alerts triggered.
const ORIGIN_CHECKED_GETS = new Set(["/api/ai/ollama/models", "/api/markets"]);
const QUICK_ADD = "/api/quick-add";

// The read-only demo still allows UI preferences (theme, layout) and previews that never write.
const READ_ONLY_DEMO_SAFE_WRITES = new Set([
  "POST /api/import/parse",
  "POST /api/import/preview",
  "POST /api/import/sheet/suggest",
  "POST /api/rules/preview",
  "PUT /api/preferences",
]);
const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function proxy(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const pathname = request.nextUrl.pathname;
  const nonce = crypto.randomUUID().replace(/-/g, "");
  // Static fallback pages (global-error and the cached offline shell) are plain HTML with a
  // fixed external script and no per-request nonce, so they use the legacy inline policy.
  const csp = contentSecurityPolicy(
    nonce,
    pathname === "/_global-error" || pathname === "/offline.html",
  );
  const requestHeaders = new Headers(request.headers);
  // Only the proxy names the signed-in user; a client-sent value would be trusted as the audit actor.
  requestHeaders.delete("x-penny-user");
  requestHeaders.set("x-request-id", requestId);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const remote = getRemoteAccess();
  const remoteHost = isRemoteHost(request.headers.get("host"), remote.host);
  // Tailscale Serve identity headers are only meaningful for the proxy mode. A LAN request that
  // reaches the same port could otherwise be mistaken for a trusted Tailscale hop.
  const lanAllowed = isLanEnabled() && isLockEnabled() && remote.mode !== "proxy";
  // next.config.ts computes HSTS at build time, and a proxy-mode install usually sets the host at
  // runtime. Send the header from here whenever this request arrived on the configured remote host.
  const hsts = remote.mode !== "off" && remoteHost;
  const finish = (response: NextResponse): NextResponse => {
    response.headers.set("X-Request-Id", requestId);
    response.headers.set("Content-Security-Policy", csp);
    if (hsts)
      response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    return response;
  };
  // Every request, page or API, must be addressed to localhost (blocks DNS rebinding).
  // Phone access admits private LAN hosts, but only while the app lock guards every request.
  if (
    !isAllowedHost(
      request.headers.get("host"),
      [...allowedHostsFromEnv(), ...(remote.host ? [remote.host] : [])],
      lanAllowed,
    )
  ) {
    return finish(new NextResponse("Forbidden: unexpected host", { status: 403 }));
  }
  // Tailscale Serve adds these headers on its own loopback hop and removes client-supplied copies.
  // A request that is not on the configured remote host must never reach a route with a forged one.
  if (!remoteHost) {
    requestHeaders.delete("tailscale-user-login");
    requestHeaders.delete("tailscale-headers-info");
  }
  // A direct LAN/loopback client can forge forwarding headers to dodge per-IP throttling or choose
  // the IP recorded in audit rows. Keep them only from the configured edge proxy.
  const trustedForwarding =
    remote.mode === "named" ||
    remote.mode === "quick" ||
    (remote.mode === "proxy" &&
      remoteHost &&
      requestHeaders.get("tailscale-headers-info") === TAILSCALE_SERVE_MARKER);
  if (!trustedForwarding) {
    requestHeaders.delete("x-forwarded-for");
    requestHeaders.delete("x-real-ip");
    requestHeaders.delete("forwarded");
  }
  if (remote.mode !== "named" && remote.mode !== "quick") {
    requestHeaders.delete("cf-connecting-ip");
  }
  const remoteCheck = remoteAccessCheck({
    host: request.headers.get("host"),
    jwt: request.headers.get("cf-access-jwt-assertion"),
    // Read the already-sanitized headers, so a non-remote host never reaches the check with a
    // forged Tailscale identity even if the check's host comparison changes later.
    proxyUser: requestHeaders.get("tailscale-user-login"),
    proxyHeadersInfo: requestHeaders.get("tailscale-headers-info"),
  });
  if (!remoteCheck.ok) {
    return finish(
      NextResponse.json(
        { error: remoteCheck.message, code: remoteCheck.code },
        { status: remoteCheck.status },
      ),
    );
  }
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (
    pathname.startsWith("/api/") &&
    Number.isFinite(declaredLength) &&
    declaredLength > apiBodyLimit(pathname)
  )
    return finish(NextResponse.json({ error: "Request body is too large" }, { status: 413 }));
  // The demo is sample data, not a workspace: browsing and previews work, nothing is saved.
  if (
    isReadOnlyDemo() &&
    !READ_ONLY_METHODS.has(request.method) &&
    !READ_ONLY_DEMO_SAFE_WRITES.has(`${request.method} ${request.nextUrl.pathname}`)
  )
    return finish(
      NextResponse.json({ error: DEMO_BLOCKED_MESSAGE, code: "demo_read_only" }, { status: 403 }),
    );

  // Phone quick-add: a bearer device token (checked by the route) replaces the session cookie and Origin.
  // A browser cannot attach that header cross-origin without a CORS preflight, which is never answered.
  if (request.nextUrl.pathname === QUICK_ADD) {
    const fetchSite = request.headers.get("sec-fetch-site");
    if (
      request.method !== "POST" ||
      !request.headers.get("authorization") ||
      fetchSite === "cross-site" ||
      fetchSite === "same-site"
    )
      return finish(NextResponse.json({ error: "unauthorized" }, { status: 401 }));
    const headers = new Headers(requestHeaders);
    headers.delete("x-workspace-id"); // the token decides the workspace
    headers.delete("cookie");
    return finish(NextResponse.next({ request: { headers } }));
  }

  // Local read-only API tokens (GET /api/v1/*) authenticate in the route, not with a cookie.
  if (
    request.method === "GET" &&
    request.nextUrl.pathname.startsWith("/api/v1/") &&
    /^Bearer\s+pny_/i.test(request.headers.get("authorization")?.trim() ?? "")
  ) {
    // The data key stays in memory after a lock (background sync needs it), so ask for a live
    // session instead: once the app is locked, by hand or by idling, a token reads nothing.
    if (isLockEnabled() && !hasLiveSession())
      return finish(NextResponse.json({ error: "locked", code: "core_locked" }, { status: 423 }));
    const headers = new Headers(requestHeaders);
    headers.delete("cookie");
    headers.delete("x-workspace-id");
    headers.delete("x-penny-user");
    return finishAfterAuth(request, headers, finish);
  }

  const locked = lockGate(request);
  if (locked) return finish(locked);

  // Native companion requests carry a device signature, never a browser cookie. They skip the
  // session gate (their routes enforce signature/nonce/scope/lock), and browser credentials are
  // stripped so a cookie can never widen their access.
  if (isCompanionNativeRequest(request)) {
    const headers = new Headers(requestHeaders);
    headers.delete("cookie");
    headers.delete("x-workspace-id");
    headers.delete("x-penny-user");
    return finishAfterAuth(request, headers, finish);
  }

  const path = request.nextUrl.pathname;
  if (
    process.env.PENNY_V3 === "1" &&
    (process.env.PENNY_DATABASE_URL || process.env.PENNY_DATABASE_APP_URL)
  ) {
    // v3 authenticates against PostgreSQL sessions. The promise is only returned in this mode;
    // v2.2 keeps the synchronous path so existing callers and tests are unchanged.
    return finishV3AfterLock(request, requestHeaders, finish) as unknown as NextResponse;
  }
  const staticAsset =
    !path.startsWith("/api/") && (path.startsWith("/_next/") || /\.[a-z0-9]+$/i.test(path));
  if (
    !staticAsset &&
    path !== "/api/access" &&
    path !== "/access" &&
    path !== "/lock" &&
    path !== "/api/lock/unlock" &&
    path !== "/api/health" &&
    path !== "/api/health/ready" &&
    // Last, so /api/health answers even when the database cannot open.
    accessEnabled()
  ) {
    const user = currentUser(request);
    if (!user)
      return path.startsWith("/api/")
        ? finish(NextResponse.json({ error: "sign-in-required" }, { status: 401 }))
        : NextResponse.redirect(new URL("/access", request.url));
    requestHeaders.set("x-penny-user", String(user.id));
    if (path.startsWith("/api/")) {
      const raw = request.headers.get("x-workspace-id");
      const ws = !raw ? defaultWorkspace(user) : Number(raw);
      const role = ws && Number.isSafeInteger(ws) ? membership(user, ws) : null;
      if (
        !user.isAdmin &&
        path !== "/api/workspaces" &&
        (!role || !allowedMemberRoute(path, request.method, role))
      )
        return finish(NextResponse.json({ error: "workspace-access-denied" }, { status: 403 }));
      if (!user.isAdmin && path === "/api/workspaces" && request.method !== "GET")
        return finish(NextResponse.json({ error: "owner-required" }, { status: 403 }));
      if (ws) requestHeaders.set("x-workspace-id", String(ws));
    }
  }

  return finishAfterAuth(request, requestHeaders, finish);
}

// Reachable without a session: the lock screen, its API, the health probe, and static files.
const LOCK_OPEN = new Set(["/lock", "/api/lock/unlock", "/api/health", "/api/health/ready"]);
// Native companion routes authenticate with their own Ed25519 device signature and must be able to
// answer 423 core_locked while the app lock is closed instead of a generic 401.
export const COMPANION_NATIVE_PATHS: ReadonlySet<string> = new Set([
  "/api/v3/companion/pair",
  "/api/v3/companion/token",
  "/api/v3/companion/snapshot",
]);

function isCompanionNativeRequest(request: NextRequest): boolean {
  const path = request.nextUrl.pathname;
  if (path === "/api/v3/companion/snapshot") {
    return (
      request.method === "GET" &&
      /^Bearer\s+pna_/i.test(request.headers.get("authorization")?.trim() ?? "")
    );
  }
  if (path === "/api/v3/companion/pair" || path === "/api/v3/companion/token") {
    return request.method === "POST";
  }
  return false;
}
const isStatic = (p: string) =>
  !p.startsWith("/api/") && (p.startsWith("/_next/") || /\.[a-z0-9]+$/i.test(p));

/**
 * The reads scripts/mcp.mjs makes, and all its token opens: GET on exactly these paths. None of them
 * needs the data key, so they answer while the key is still wrapped. A route that decrypts saved
 * logins, or changes anything on GET, must never be added here.
 */
export const MCP_READ_PATHS: ReadonlySet<string> = new Set([
  "/api/overview",
  "/api/transactions",
  "/api/summary",
  "/api/assets",
  "/api/planned",
  "/api/balance-forecast",
  "/api/cash-ahead",
  "/api/cashflow-health",
  "/api/insights",
  "/api/pension",
  "/api/pension/report",
  "/api/insurance",
  "/api/activity",
]);

/**
 * The only MCP writes: a new draft, or a decision on one. The routes still refuse everything while
 * the writes flag is off, so this list only says where the token may stand in for a session.
 */
export const MCP_WRITE_PATHS: ReadonlySet<string> = new Set(["/api/mcp/drafts"]);
const MCP_DRAFT_PATH = /^\/api\/mcp\/drafts\/\d+$/;
/** The MCP server reads the flag and the draft list from here; nothing personal in it. */
const MCP_DRAFT_STATUS = "/api/mcp/drafts";

/** With the app lock on, everything else needs a live session cookie. */
function lockGate(request: NextRequest): NextResponse | null {
  const path = request.nextUrl.pathname;
  if (
    LOCK_OPEN.has(path) ||
    isCompanionNativeRequest(request) ||
    isStatic(path) ||
    !isLockEnabled()
  )
    return null;
  if (touchSession(request.cookies.get(SESSION_COOKIE)?.value)) return null;
  // The local MCP server has no session. Its token stands in for one on these reads only, and no
  // cookie is issued; the host check above and the user sign-in below still apply.
  if (
    request.method === "GET" &&
    MCP_READ_PATHS.has(path) &&
    isMcpToken(request.headers.get(MCP_TOKEN_HEADER))
  )
    return null;
  // A write is only a draft until a person approves it, and the route refuses it while the flag is
  // off. The token still stands in for a session on exactly these paths.
  const mcpWrite =
    (request.method === "POST" && MCP_WRITE_PATHS.has(path)) ||
    (request.method === "GET" && path === MCP_DRAFT_STATUS) ||
    (request.method === "PATCH" && MCP_DRAFT_PATH.test(path));
  if (mcpWrite && isMcpToken(request.headers.get(MCP_TOKEN_HEADER))) return null;
  if (path.startsWith("/api/")) return NextResponse.json({ error: "locked" }, { status: 401 });
  const url = new URL("/lock", request.url);
  // Keep the query too (month, filters), so unlocking returns to the same view.
  if (path !== "/") url.searchParams.set("next", path + request.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/:path*"],
};

function finishAfterAuth(
  request: NextRequest,
  requestHeaders: Headers,
  finish: (response: NextResponse) => NextResponse,
): NextResponse {
  if (!request.nextUrl.pathname.startsWith("/api/")) {
    return finish(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  // Browsers mark requests from other sites; no API call, read or write, should come from one.
  // ("same-site" covers sibling hosts such as other *.localhost apps.)
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site" || fetchSite === "same-site") {
    return finish(new NextResponse("Forbidden: cross-site request blocked", { status: 403 }));
  }

  // Native companion requests are authenticated with an Ed25519 signature (pairing is bound to a
  // one-time challenge), so they carry no browser Origin/Referer. Their routes enforce host,
  // Tailscale Serve identity, rate limits, signature, nonce and app lock.
  if (isCompanionNativeRequest(request)) {
    return finish(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  if (!MUTATING_METHODS.has(request.method) && !ORIGIN_CHECKED_GETS.has(request.nextUrl.pathname)) {
    return finish(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  // SSE streams use POST too (sync), but they're still subject to the
  // same-origin requirement, so no exception needed.

  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const host = request.headers.get("host");

  // Accept requests where Origin or Referer points to our own host.
  // Reject requests with no origin AND no referer (suspicious for a
  // mutating call from a browser context).
  if (!origin && !referer) {
    return finish(
      new NextResponse("Forbidden: missing origin/referer", {
        status: 403,
      }),
    );
  }

  const allowed = (value: string | null): boolean => {
    if (!value) return false;
    try {
      const url = new URL(value);
      return url.host === host;
    } catch {
      return false;
    }
  };

  if (origin && !allowed(origin)) {
    return finish(
      new NextResponse("Forbidden: cross-origin request blocked", {
        status: 403,
      }),
    );
  }
  if (!origin && referer && !allowed(referer)) {
    return finish(
      new NextResponse("Forbidden: cross-origin referer", {
        status: 403,
      }),
    );
  }

  return finish(NextResponse.next({ request: { headers: requestHeaders } }));
}

async function finishV3AfterLock(
  request: NextRequest,
  requestHeaders: Headers,
  finish: (response: NextResponse) => NextResponse,
): Promise<NextResponse> {
  const path = request.nextUrl.pathname;
  const staticAsset =
    !path.startsWith("/api/") && (path.startsWith("/_next/") || /\.[a-z0-9]+$/i.test(path));
  if (!staticAsset) {
    const { applyV3ProxyAuth } = await import("@/server/v3/auth/proxy-auth");
    const authResponse = await applyV3ProxyAuth(request, requestHeaders);
    if (authResponse) return finish(authResponse);
  }
  return finishAfterAuth(request, requestHeaders, finish);
}
