/**
 * Production host validation for the companion transport. The Core is reachable only at
 * https://<host>.ts.net over Tailscale MagicDNS. HTTP, IP literals, localhost, LAN names, ports
 * and non-`.ts.net` hosts are refused.
 */
export type HostResult =
  { ok: true; host: string; baseUrl: string } | { ok: false; code: "invalid_host" };

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function normalizeCompanionHost(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase().replace(/\.$/, "");
  if (!trimmed || trimmed.length > 253) return null;
  if (trimmed.includes("://") || trimmed.includes("/") || trimmed.includes("@")) return null;
  if (trimmed.includes(":") || trimmed.startsWith("[") || trimmed.endsWith("]")) return null;
  if (trimmed.includes("..") || trimmed.includes(" ")) return null;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(trimmed)) return null;
  if (!trimmed.endsWith(".ts.net")) return null;
  if (trimmed.length <= ".ts.net".length) return null;
  const labels = trimmed.split(".");
  if (labels.length < 4) return null;
  if (labels.some((label) => !LABEL.test(label))) return null;
  if (labels[labels.length - 2] !== "ts" || labels[labels.length - 1] !== "net") return null;
  return trimmed;
}

export function validateCompanionHost(value: unknown): HostResult {
  const host = normalizeCompanionHost(value);
  if (!host) return { ok: false, code: "invalid_host" };
  return { ok: true, host, baseUrl: `https://${host}` };
}

/** Defense in depth for responses/redirects: only https on the exact paired `.ts.net` host. */
export function assertCompanionUrl(url: string, expectedHost: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("invalid_url");
  }
  if (parsed.protocol !== "https:") throw new Error("insecure_url");
  if (parsed.username || parsed.password) throw new Error("invalid_url");
  if (parsed.port && parsed.port !== "443") throw new Error("invalid_url");
  if (parsed.hash) throw new Error("invalid_url");
  if (parsed.hostname !== expectedHost || !normalizeCompanionHost(parsed.hostname)) {
    throw new Error("host_mismatch");
  }
  return parsed;
}

/** Parses and validates the QR pairing payload `{v:1, host, challenge, code}`. */
export function parsePairingQrText(
  text: string,
):
  | { ok: true; host: string; baseUrl: string; challenge: string; code: string }
  | { ok: false; code: string } {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return { ok: false, code: "invalid_qr" };
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, code: "invalid_qr" };
  }
  const record = payload as Record<string, unknown>;
  if (record.v !== 1) return { ok: false, code: "unsupported_qr" };
  const host = validateCompanionHost(record.host);
  if (!host.ok) return { ok: false, code: host.code };
  if (typeof record.challenge !== "string" || !/^[A-Za-z0-9_-]{20,200}$/.test(record.challenge)) {
    return { ok: false, code: "invalid_qr" };
  }
  if (typeof record.code !== "string" || !/^\d{6}$/.test(record.code)) {
    return { ok: false, code: "invalid_qr" };
  }
  if (Object.keys(record).some((key) => !["v", "host", "challenge", "code"].includes(key))) {
    return { ok: false, code: "invalid_qr" };
  }
  return {
    ok: true,
    host: host.host,
    baseUrl: host.baseUrl,
    challenge: record.challenge,
    code: record.code,
  };
}
