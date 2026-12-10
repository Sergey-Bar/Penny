import "server-only";

import { getRemoteAccess, isRemoteHost } from "@/server/remote-access/config";

/** The marker Tailscale Serve injects when its own headers are trustworthy. */
const TAILSCALE_SERVE_MARKER = "https://tailscale.com/s/serve-headers";

/**
 * True only when the request provably arrived through the configured TLS edge. A direct LAN
 * request can forge X-Forwarded-Proto, so the header alone is never enough to call a hop secure.
 */
function isTrustedProxyRequest(request: Request): boolean {
  const remote = getRemoteAccess();
  if (remote.mode === "off" || remote.mode === "quick") return false;
  if (!isRemoteHost(request.headers.get("host"), remote.host)) return false;
  if (remote.mode === "proxy") {
    return request.headers.get("tailscale-headers-info") === TAILSCALE_SERVE_MARKER;
  }
  // Cloudflare Access: the proxy already verified the assertion before the route runs.
  return Boolean(request.headers.get("cf-access-jwt-assertion"));
}

/** https at the socket, or https terminated at the configured reverse proxy (never a bare header). */
export function requestIsHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  // Next builds `request.url` from X-Forwarded-Proto. A forged header would therefore make the URL
  // look https, so when a forwarded protocol is present only the trusted-proxy marker may confirm it.
  if (forwarded) return forwarded === "https" && isTrustedProxyRequest(request);
  return new URL(request.url).protocol === "https:";
}
