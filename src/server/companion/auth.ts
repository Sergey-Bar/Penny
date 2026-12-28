import "server-only";

import crypto from "node:crypto";
import { consumeRateLimit, type SqlClient } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { isKeyLocked } from "@/server/lib/encryption";
import { getRemoteAccess } from "@/server/remote-access/config";
import { normalizeTailscaleHost } from "@/lib/remote-access";
import { requestClientIp } from "@/server/v3/auth/client-ip";

/** A locked Core answers 423 without reading or returning financial data. */
export function assertCompanionUnlocked(): void {
  if (isKeyLocked()) {
    throw new ApiError("The Penny Core is locked", 423, "core_locked");
  }
}

/** Companion pairing/token/snapshot require Tailscale Serve `proxy` mode with a `.ts.net` host. */
export function companionTailscaleHost(): string {
  const remote = getRemoteAccess();
  const host = remote.mode === "proxy" ? normalizeTailscaleHost(remote.host) : null;
  if (!host || remote.users.length === 0) {
    throw new ApiError(
      "Companion devices require Tailscale Serve remote access",
      409,
      "companion_requires_tailscale",
    );
  }
  return host;
}

export async function companionRateLimit(
  client: SqlClient,
  scope: string,
  key: string,
  limit: number,
  windowMs: number,
): Promise<void> {
  const result = await consumeRateLimit(client, { scope, key, limit, windowMs });
  if (!result.allowed) {
    throw new ApiError("Too many attempts; wait before trying again", 429, "rate_limited");
  }
}

export function companionClientKey(request: Request): string {
  return requestClientIp(request);
}

export function bodySha256(body: string): string {
  return crypto.createHash("sha256").update(body, "utf8").digest("hex");
}

export async function readLimitedJson(request: Request, maxBytes = 16 * 1024): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new ApiError("Request body is too large", 413, "bad_request");
  }
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new ApiError("Request body is too large", 413, "bad_request");
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError("Invalid JSON", 400, "bad_json");
  }
}

export function bearerDeviceToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

/** Decodes base64url or standard base64 without accepting garbage. */
export function decodeBase64Flexible(value: string): Buffer {
  const cleaned = String(value ?? "").trim();
  if (!/^[A-Za-z0-9+/=_-]+$/.test(cleaned)) {
    throw new ApiError("Invalid base64 value", 400, "bad_request");
  }
  return /[+/=]/.test(cleaned) ? Buffer.from(cleaned, "base64") : Buffer.from(cleaned, "base64url");
}

/** Signature headers used by the companion app for signed requests. */
export interface CompanionSignedHeaders {
  token: string;
  timestamp: string;
  nonce: string;
  signature: string;
}

export function companionSignedHeaders(request: Request): CompanionSignedHeaders {
  const token = bearerDeviceToken(request);
  const timestamp = request.headers.get("x-penny-timestamp")?.trim() ?? "";
  const nonce = request.headers.get("x-penny-nonce")?.trim() ?? "";
  const signature = request.headers.get("x-penny-signature")?.trim() ?? "";
  if (!token || !timestamp || !nonce || !signature) {
    throw new ApiError("Missing companion request headers", 401, "unauthorized");
  }
  return { token, timestamp, nonce, signature };
}

/** Whether an If-None-Match header matches the entity tag. */
export function etagMatches(header: string | null, etag: string): boolean {
  if (!header) return false;
  const target = etag.replace(/^W\//, "").replace(/"/g, "").trim();
  return header.split(",").some((part) => {
    const candidate = part.trim();
    if (candidate === "*") return true;
    return candidate.replace(/^W\//, "").replace(/"/g, "").trim() === target;
  });
}
