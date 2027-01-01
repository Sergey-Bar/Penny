import "server-only";

import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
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
import { requireV3Database, v3Database } from "@/server/v3/db";
import { getDb } from "@/server/db";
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
const SCRYPT_COST = 17;
const SCRYPT_MIN = 14;
const SCRYPT_MAX = 17;
const DUMMY_SALT = "00000000000000000000000000000000";
const DUMMY_HASH = "00".repeat(64);
const IP_MAX_FAILURES = 10;
const ipKeyOf = (ip: string) => ip.trim().slice(0, 64) || "local";
const scryptOptions = (cost: number) => ({
  N: 2 ** cost,
  r: 8,
  p: 1,
  maxmem: 128 * 2 ** cost * 8 * 2,
});
const hashPassword = (password: string, salt: string) =>
  `scrypt$${SCRYPT_COST}$${salt}$${scryptSync(password, salt, 64, scryptOptions(SCRYPT_COST)).toString("hex")}`;
function verifyPassword(password: string, stored: string): boolean {
  let cost = SCRYPT_COST;
  let salt = DUMMY_SALT;
  let hash = DUMMY_HASH;
  const [scheme, costText, storedSalt, storedHash] = stored.split("$");
  if (scheme === "scrypt" && storedSalt && storedHash && Number.isInteger(Number(costText))) {
    const parsed = Number(costText);
    if (parsed >= SCRYPT_MIN && parsed <= SCRYPT_MAX) {
      cost = parsed;
      salt = storedSalt;
      hash = storedHash;
    }
  } else {
    const [legacySalt, legacyHash] = stored.split(":");
    if (legacySalt && legacyHash) {
      cost = SCRYPT_MIN;
      salt = legacySalt;
      hash = legacyHash;
    }
  }
  const expected = Buffer.from(hash, "hex");
  if (expected.length !== 64) return false;
  return timingSafeEqual(scryptSync(password, salt, 64, scryptOptions(cost)), expected);
}

export const accessEnabled = () => !!getDb().prepare("SELECT 1 FROM app_users LIMIT 1").get();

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
  const client = v3Database();
  if (!client) {
    const row = getDb()
      .prepare(
        "SELECT u.id,u.name,u.username,u.is_admin AS isAdmin FROM user_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>datetime('now') AND u.disabled=0",
      )
      .get(digest(token)) as AppUser | undefined;
    return row ? { ...row, isAdmin: !!row.isAdmin } : null;
  }
  const session = await currentPlatformUser(client, token);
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
  const client = v3Database();
  if (!client) {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 60 ||
      typeof username !== "string" ||
      !/^[a-zA-Z0-9_.-]{3,50}$/.test(username) ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 200
    )
      throw new ApiError(
        "Use a name, a 3–50 character username and a password of at least 12 characters",
        400,
      );
    const salt = randomBytes(16).toString("hex");
    const passwordHash = hashPassword(password, salt);
    return Number(
      getDb()
        .prepare("INSERT INTO app_users(name,username,password_hash,is_admin) VALUES (?,?,?,?)")
        .run(name.trim(), username.toLowerCase(), passwordHash, admin ? 1 : 0).lastInsertRowid,
    );
  }
  return createPlatformUser(client, { name, username, password, admin });
}

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export async function newSession(userId: number, meta: SessionMeta = {}): Promise<string> {
  const client = v3Database();
  if (!client) {
    const token = randomBytes(32).toString("hex");
    const db = getDb();
    const userAgent = meta.userAgent?.slice(0, 300) ?? null;
    const ip = meta.ip?.slice(0, 80) ?? null;
    const known = db
      .prepare(
        `SELECT 1 FROM user_sessions
         WHERE user_id = ? AND user_agent IS ? AND ip IS ? AND expires_at > datetime('now') LIMIT 1`,
      )
      .get(userId, userAgent, ip);
    db.prepare(
      "INSERT INTO user_sessions(token_hash,user_id,expires_at,created_at,last_seen_at,user_agent,ip) VALUES (?,?,datetime('now','+7 days'),datetime('now'),datetime('now'),?,?)",
    ).run(digest(token), userId, userAgent, ip);
    if (!known) {
      db.prepare("INSERT INTO access_audit(user_id, action) VALUES (?, 'login-new-device')").run(
        userId,
      );
    }
    return token;
  }
  return createPlatformSession(client, userId, meta);
}

/** Password check for sensitive settings changes; never creates a session. */
export async function checkUserPassword(userId: number, password: unknown): Promise<boolean> {
  const client = v3Database();
  if (!client) {
    if (typeof password !== "string" || password.length > 200) return false;
    const row = getDb()
      .prepare("SELECT password_hash AS hash FROM app_users WHERE id = ? AND disabled = 0")
      .get(userId) as { hash: string } | undefined;
    if (!row) return false;
    return verifyPassword(password, row.hash);
  }
  return checkPlatformPassword(client, userId, password);
}

export type AuthenticationResult = { token: string } | { challenge: string };

export async function authenticate(
  username: unknown,
  password: unknown,
  ip = "local",
  meta: Omit<SessionMeta, "ip"> = {},
): Promise<AuthenticationResult> {
  const client = v3Database();
  if (!client) {
    if (
      typeof username !== "string" ||
      username.length > 50 ||
      typeof password !== "string" ||
      password.length > 200
    )
      throw new ApiError("Invalid credentials", 401);
    const db = getDb(),
      key = username.toLowerCase(),
      ipKey = ipKeyOf(ip),
      now = Date.now(),
      attempt = db
        .prepare("SELECT failures,blocked_until FROM access_attempts WHERE username=?")
        .get(key) as { failures: number; blocked_until: number } | undefined,
      ipAttempt = db
        .prepare("SELECT failures,blocked_until FROM access_ip_attempts WHERE ip=?")
        .get(ipKey) as { failures: number; blocked_until: number } | undefined;
    if (attempt && attempt.blocked_until > now) throw new ApiError("Wait before trying again", 429);
    if (ipAttempt && ipAttempt.blocked_until > now)
      throw new ApiError("Wait before trying again", 429);
    const user = db
      .prepare("SELECT id,password_hash FROM app_users WHERE username=? AND disabled=0")
      .get(username.toLowerCase()) as { id: number; password_hash: string } | undefined;
    const stored = user?.password_hash ?? `scrypt$${SCRYPT_COST}$${DUMMY_SALT}$${DUMMY_HASH}`;
    const valid = verifyPassword(password, stored);
    if (!user || !valid) {
      const failures =
        (attempt && attempt.blocked_until > 0 && attempt.blocked_until <= now
          ? 0
          : (attempt?.failures ?? 0)) + 1;
      const ipFailures =
        (ipAttempt && ipAttempt.blocked_until > 0 && ipAttempt.blocked_until <= now
          ? 0
          : (ipAttempt?.failures ?? 0)) + 1;
      db.prepare(
        "INSERT INTO access_attempts(username,failures,blocked_until) VALUES (?,?,?) ON CONFLICT(username) DO UPDATE SET failures=excluded.failures,blocked_until=excluded.blocked_until",
      ).run(key, failures, failures >= 5 ? now + 15 * 60 * 1000 : 0);
      db.prepare(
        "INSERT INTO access_ip_attempts(ip,failures,blocked_until) VALUES (?,?,?) ON CONFLICT(ip) DO UPDATE SET failures=excluded.failures,blocked_until=excluded.blocked_until",
      ).run(ipKey, ipFailures, ipFailures >= IP_MAX_FAILURES ? now + 15 * 60 * 1000 : 0);
      throw new ApiError("Invalid credentials", 401);
    }
    db.prepare("DELETE FROM access_attempts WHERE username=?").run(key);
    if (!stored.startsWith(`scrypt$${SCRYPT_COST}$`))
      db.prepare("UPDATE app_users SET password_hash=? WHERE id=?").run(
        hashPassword(password, randomBytes(16).toString("hex")),
        user.id,
      );
    db.prepare("DELETE FROM access_ip_attempts WHERE ip=?").run(ipKey);
    return { token: await newSession(user.id, { ...meta, ip }) };
  }
  try {
    const result = await authenticatePlatformUser(client, {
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
