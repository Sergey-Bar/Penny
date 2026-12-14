/**
 * Push services a browser can legitimately register with. The subscribe route must never accept an
 * arbitrary https URL: the server POSTs a signed message to it, which would make the endpoint a
 * server-side request forgery primitive. Hosts are matched exactly; Windows uses per-tenant
 * subdomains, so only that suffix is wildcarded.
 */
const ALLOWED_HOSTS = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
  "web.push.apple.com",
]);

const ALLOWED_SUFFIXES = [".notify.windows.com"];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  if (!endpoint || endpoint.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  if (ALLOWED_HOSTS.has(host)) return true;
  return ALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
}
