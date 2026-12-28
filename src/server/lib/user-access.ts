import "server-only";

import { createHash } from "node:crypto";
import { ApiError } from "@/server/lib/api-error";
import { readAuthUser } from "@/server/lib/auth-headers";
import {
  authenticatePlatformUser,
  checkPlatformPassword,
  consumePlatformTwoFactorChallenge,
  createPlatformSession,
  createPlatformUser,
  currentPlatformUser,
  isDomainError,
  revokePlatformSession,
} from "@penny/db";
import { platformDataKey } from "@/server/v3/auth/data-key";
import { requireV3Database } from "@/server/v3/db";
import { getRemoteAccess } from "@/server/remote-access/config";

export const USER_COOKIE = "penny-user";
export type AppUser = {
  id: number;
  name: string;
  username: string;
  isAdmin: boolean;
  workspaceId?: number | null;
  role?: "admin" | "editor" | "viewer" | null;
};
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

function cookieToken(request: Request) {
  return (
    request.headers
      .get("cookie")
      ?.split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(USER_COOKIE + "="))
      ?.slice(USER_COOKIE.length + 1) ?? null
  );
}

export function clientIp(request: Request): string {
  // Cloudflare sets this header; a LAN client can set it too. Trust it only when a Cloudflare
  // tunnel/quick tunnel is the configured remote access mode, not on loopback or LAN.
  const mode = getRemoteAccess().mode;
  if (mode === "named" || mode === "quick") {
    const direct = request.headers.get("cf-connecting-ip")?.trim();
    if (direct) return direct.slice(0, 64);
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);
  return "local";
}

/**
 * The signed-in user the proxy authenticated for this request. The proxy resolves the PostgreSQL
 * session and sets trusted headers; routes never read the session cookie themselves.
 */
export function currentUser(request: Request): AppUser | null {
  const auth = readAuthUser(request.headers);
  if (!auth) return null;
  return {
    id: auth.id,
    name: auth.name,
    username: auth.username,
    isAdmin: auth.isAdmin,
    workspaceId: auth.workspaceId,
    role: auth.role,
  };
}

/** Header user when the proxy authenticated this request; otherwise the PostgreSQL session cookie. */
export async function resolveRequestUser(request: Request): Promise<AppUser | null> {
  const fromHeader = currentUser(request);
  if (fromHeader) return fromHeader;
  const token = cookieToken(request);
  if (!token) return null;
  const session = await currentPlatformUser(requireV3Database(), token);
  return session ? session.user : null;
}

/** The role the proxy validated for the request's workspace. */
export function membership(user: AppUser, ws: number): "viewer" | "editor" | null {
  if (user.isAdmin) return "editor";
  if (user.workspaceId === ws && (user.role === "viewer" || user.role === "editor"))
    return user.role;
  return null;
}

/** The workspace the proxy selected for the signed-in user. */
export function defaultWorkspace(user: AppUser) {
  return user.workspaceId ?? null;
}

export async function createUser(
  name: unknown,
  username: unknown,
  password: unknown,
  admin = false,
): Promise<number> {
  return createPlatformUser(requireV3Database(), { name, username, password, admin });
}

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export async function newSession(userId: number, meta: SessionMeta = {}): Promise<string> {
  return createPlatformSession(requireV3Database(), userId, meta);
}

/** Password check for sensitive settings changes; never creates a session. */
export async function checkUserPassword(userId: number, password: unknown): Promise<boolean> {
  return checkPlatformPassword(requireV3Database(), userId, password);
}

export type AuthenticationResult = { token: string } | { challenge: string };

export async function authenticate(
  username: unknown,
  password: unknown,
  ip = "local",
  meta: Omit<SessionMeta, "ip"> = {},
): Promise<AuthenticationResult> {
  try {
    const result = await authenticatePlatformUser(requireV3Database(), {
      username,
      password,
      ip,
      meta,
    });
    return "challenge" in result ? { challenge: result.challenge } : { token: result.token };
  } catch (error) {
    if (isDomainError(error)) throw new ApiError(error.message, error.status);
    throw error;
  }
}

/** Backwards-compatible helper for callers that have no second-factor flow (tests, CLI). */
export async function loginUser(
  username: unknown,
  password: unknown,
  ip = "local",
  meta: Omit<SessionMeta, "ip"> = {},
): Promise<string> {
  const result = await authenticate(username, password, ip, meta);
  if ("challenge" in result) throw new ApiError("Two-factor code required", 401);
  return result.token;
}

/** Finishes a two-factor login after the challenge and the TOTP or recovery code verify. */
export async function loginWithTwoFactor(
  challenge: unknown,
  code: unknown,
  meta: Omit<SessionMeta, "ip"> = {},
): Promise<string> {
  if (typeof challenge !== "string" || typeof code !== "string") {
    throw new ApiError("Invalid two-factor code", 401);
  }
  const db = requireV3Database();
  const outcome = await consumePlatformTwoFactorChallenge(db, challenge, code, platformDataKey());
  if (!outcome) throw new ApiError("Invalid or expired two-factor code", 401);
  await db.query("DELETE FROM access_attempts WHERE username = $1", [
    outcome.username.toLowerCase(),
  ]);
  await db.query("INSERT INTO access_audit (user_id, action) VALUES ($1, 'login-2fa')", [
    outcome.userId,
  ]);
  return createPlatformSession(db, outcome.userId, { ...meta, ip: outcome.ip ?? "local" });
}

export async function endUserSession(request: Request): Promise<void> {
  const token = cookieToken(request);
  if (token) await revokePlatformSession(requireV3Database(), token);
}

/** Fail closed for every API not explicitly supported for household members. */
export { allowedMemberRoute } from "@/server/lib/member-route-policy";

export interface UserSessionView {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  userAgent: string | null;
  ip: string | null;
  current: boolean;
}

const iso = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : String(value);

/** The current sign-in's own devices; never another user's sessions. */
export async function listUserSessions(
  request: Request,
  user: AppUser,
): Promise<UserSessionView[]> {
  const current = digest(cookieToken(request) ?? "");
  const rows = await requireV3Database().all<{
    id: string;
    createdAt: Date | string;
    lastSeenAt: Date | string | null;
    expiresAt: Date | string;
    userAgent: string | null;
    ip: string | null;
  }>(
    `SELECT token_hash AS id, created_at AS "createdAt", last_seen_at AS "lastSeenAt",
            expires_at AS "expiresAt", user_agent AS "userAgent", ip
       FROM user_sessions WHERE user_id = $1 AND expires_at > now()
      ORDER BY COALESCE(last_seen_at, created_at) DESC`,
    [user.id],
  );
  return rows.map((row) => ({
    ...row,
    createdAt: iso(row.createdAt),
    lastSeenAt: row.lastSeenAt ? iso(row.lastSeenAt) : iso(row.createdAt),
    expiresAt: iso(row.expiresAt),
    current: row.id === current,
  }));
}

/** Immediate revocation: the cookie stops verifying on the next request. */
export async function revokeUserSession(
  request: Request,
  user: AppUser,
  id: string,
): Promise<{ removed: boolean; wasCurrent: boolean }> {
  if (!/^[0-9a-f]{64}$/.test(id)) return { removed: false, wasCurrent: false };
  const current = digest(cookieToken(request) ?? "");
  const db = requireV3Database();
  const result = await db.query(
    "DELETE FROM user_sessions WHERE token_hash = $1 AND user_id = $2",
    [id, user.id],
  );
  const removed = (result.rowCount ?? 0) > 0;
  if (removed) {
    await db.query("INSERT INTO access_audit (user_id, action) VALUES ($1, 'session-revoked')", [
      user.id,
    ]);
  }
  return { removed, wasCurrent: removed && id === current };
}

export async function revokeOtherSessions(request: Request, user: AppUser): Promise<number> {
  const current = digest(cookieToken(request) ?? "");
  const db = requireV3Database();
  const result = await db.query(
    "DELETE FROM user_sessions WHERE user_id = $1 AND token_hash <> $2",
    [user.id, current],
  );
  const removed = result.rowCount ?? 0;
  if (removed > 0) {
    await db.query(
      "INSERT INTO access_audit (user_id, action) VALUES ($1, 'sessions-revoked-others')",
      [user.id],
    );
  }
  return removed;
}
