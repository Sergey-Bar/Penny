import { createHash, randomBytes } from "node:crypto";

/** Scopes are read-only in the first round; there is deliberately no write scope. */
export const API_TOKEN_SCOPES = [
  "read:transactions",
  "read:reports",
  "read:networth",
  "read:pension",
] as const;
export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number];

export const TOKEN_PREFIX = "pny_";

export function normalizeTokenScopes(input: unknown): ApiTokenScope[] | null {
  if (input == null) return ["read:transactions", "read:networth"];
  if (!Array.isArray(input) || input.length === 0 || input.length > API_TOKEN_SCOPES.length)
    return null;
  const known = new Set<string>(API_TOKEN_SCOPES);
  if (input.some((scope) => typeof scope !== "string" || !known.has(scope))) return null;
  return API_TOKEN_SCOPES.filter((scope) => input.includes(scope));
}

/** A fresh token (shown once). Only its SHA-256 hash is stored. */
export function generateApiToken(): string {
  return `${TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function tokenPrefix(token: string): string {
  return token.slice(0, 8);
}

export function isValidTokenFormat(token: string): boolean {
  return (
    typeof token === "string" &&
    token.startsWith(TOKEN_PREFIX) &&
    token.length >= 30 &&
    token.length <= 128 &&
    /^[A-Za-z0-9_-]+$/.test(token.slice(TOKEN_PREFIX.length))
  );
}

export function tokenHasScope(scopes: readonly string[], required: ApiTokenScope): boolean {
  return scopes.includes(required);
}

export function isLoopbackAddress(address: string | null | undefined): boolean {
  if (!address) return false;
  const clean = address.trim().replace(/^::ffff:/, "");
  return clean === "127.0.0.1" || clean === "::1" || clean === "localhost";
}

/** Sliding-window rate check: true when the call is allowed, false when over the limit. */
export function checkRateLimit(
  timestamps: number[],
  now: number,
  limit = 60,
  windowMs = 60_000,
): { allowed: boolean; remaining: number; kept: number[] } {
  const kept = timestamps.filter((t) => now - t < windowMs);
  if (kept.length >= limit) return { allowed: false, remaining: 0, kept };
  kept.push(now);
  return { allowed: true, remaining: Math.max(0, limit - kept.length), kept };
}
