import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const WEBHOOK_EVENTS = [
  "transaction.created",
  "sync.completed",
  "sync.failed",
  "budget.threshold",
  "report.ready",
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

const PRIVATE_HOST =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$|\[?fc|\[?fd|\[?fe80|metadata\.google\.internal)/i;

/**
 * Outbound webhooks go only to a user-configured public HTTPS URL. Blocks credentials in the URL,
 * non-HTTPS schemes, loopback, private networks, link-local/metadata addresses and obvious internal
 * hostnames (SSRF and replay-safe).
 */
export function validateWebhookUrl(
  value: string,
): { ok: true; url: URL } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: "Invalid webhook URL" };
  }
  if (url.protocol !== "https:") return { ok: false, error: "Webhook URL must use HTTPS" };
  if (url.username || url.password)
    return { ok: false, error: "Webhook URL must not contain credentials" };
  const host = url.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal"))
    return { ok: false, error: "Webhook URL must be public" };
  if (PRIVATE_HOST.test(host) || (/^\d+\.\d+\.\d+\.\d+$/.test(host) && isPrivateIpv4(host)))
    return { ok: false, error: "Webhook URL must be public" };
  if (host.startsWith("[")) {
    const v6 = host.slice(1, -1);
    if (v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80"))
      return { ok: false, error: "Webhook URL must be public" };
  }
  return { ok: true, url };
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
    return true;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

export function normalizeWebhookEvents(input: unknown): WebhookEvent[] | null {
  if (!Array.isArray(input) || input.length === 0) return null;
  const known = new Set<string>(WEBHOOK_EVENTS);
  if (input.some((event) => typeof event !== "string" || !known.has(event))) return null;
  return WEBHOOK_EVENTS.filter((event) => input.includes(event));
}

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString("base64url")}`;
}

export function webhookSignature(secret: string, body: string, timestamp: number): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

export function verifyWebhookSignature(
  secret: string,
  body: string,
  signature: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
): boolean {
  const parts = Object.fromEntries(
    signature.split(",").map((part) => {
      const index = part.indexOf("=");
      return [part.slice(0, index), part.slice(index + 1)];
    }),
  );
  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > toleranceSeconds)
    return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  const actual = String(parts.v1 ?? "");
  if (expected.length !== actual.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
  } catch {
    return false;
  }
}

/** Retry backoff in seconds after attempt n (1-based); replaces the schedule after the last try. */
export const WEBHOOK_BACKOFF_SECONDS = [60, 300, 1800, 7200, 21600] as const;

export function nextWebhookAttempt(
  attempts: number,
  failedAtMs = Date.now(),
): { retry: boolean; delaySeconds: number; nextAt: string | null } {
  if (attempts >= WEBHOOK_BACKOFF_SECONDS.length)
    return { retry: false, delaySeconds: 0, nextAt: null };
  const delaySeconds = WEBHOOK_BACKOFF_SECONDS[Math.max(0, attempts - 1)];
  return {
    retry: true,
    delaySeconds,
    nextAt: new Date(failedAtMs + delaySeconds * 1000).toISOString(),
  };
}
