import "server-only";

import { ApiError } from "@/server/lib/api-error";
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { getDb } from "@/server/db";
export const USER_COOKIE = "penny-user";
/** New password hashes use this scrypt cost; a legacy N=16384 hash is upgraded after a good login. */
export const SCRYPT_N = 2 ** 17;
const SCRYPT_LEGACY = 2 ** 14;
const scryptOptions = (n: number) => ({ N: n, r: 8, p: 1, maxmem: 128 * n * 8 * 2 });
export type AppUser = { id: number; name: string; username: string; isAdmin: boolean };
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

/** `N:salt:hash` for new hashes; `salt:hash` is the format written before the cost bump. */
function hashPassword(password: string, n = SCRYPT_N): string {
  const salt = randomBytes(16).toString("hex");
  return `${n}:${salt}:${scryptSync(password, salt, 64, scryptOptions(n)).toString("hex")}`;
}

function parsePasswordHash(stored: string): {
  n: number;
  salt: string;
  hash: string;
  legacy: boolean;
} {
  const parts = stored.split(":");
  if (parts.length === 3) {
    const n = Number(parts[0]);
    return {
      n: Number.isFinite(n) && n >= 2 ** 14 ? n : SCRYPT_LEGACY,
      salt: parts[1],
      hash: parts[2],
      legacy: false,
    };
  }
  return { n: SCRYPT_LEGACY, salt: parts[0] ?? "", hash: parts[1] ?? "", legacy: true };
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
export function currentUser(request: Request): AppUser | null {
  const token = cookieToken(request);
  if (!token) return null;
  const row = getDb()
    .prepare(
      "SELECT u.id,u.name,u.username,u.is_admin AS isAdmin FROM user_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>datetime('now') AND u.disabled=0",
    )
    .get(digest(token)) as AppUser | undefined;
  return row ? { ...row, isAdmin: !!row.isAdmin } : null;
}
export function membership(user: AppUser, ws: number): "viewer" | "editor" | null {
  if (user.isAdmin) return "editor";
  return (
    (
      getDb()
        .prepare("SELECT role FROM workspace_members WHERE user_id=? AND workspace_id=?")
        .get(user.id, ws) as { role: "viewer" | "editor" } | undefined
    )?.role ?? null
  );
}
export function defaultWorkspace(user: AppUser) {
  return (
    (
      getDb()
        .prepare(
          user.isAdmin
            ? "SELECT id FROM workspaces ORDER BY id LIMIT 1"
            : "SELECT workspace_id AS id FROM workspace_members WHERE user_id=? ORDER BY workspace_id LIMIT 1",
        )
        .get(...(user.isAdmin ? [] : [user.id])) as { id: number } | undefined
    )?.id ?? null
  );
}
export function createUser(name: unknown, username: unknown, password: unknown, admin = false) {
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
  const passwordHash = hashPassword(password);
  return Number(
    getDb()
      .prepare("INSERT INTO app_users(name,username,password_hash,is_admin) VALUES (?,?,?,?)")
      .run(name.trim(), username.toLowerCase(), passwordHash, admin ? 1 : 0).lastInsertRowid,
  );
}
export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export function newSession(userId: number, meta: SessionMeta = {}) {
  const token = randomBytes(32).toString("hex");
  getDb()
    .prepare(
      "INSERT INTO user_sessions(token_hash,user_id,expires_at,created_at,last_seen_at,user_agent,ip) VALUES (?,?,datetime('now','+7 days'),datetime('now'),datetime('now'),?,?)",
    )
    .run(
      digest(token),
      userId,
      meta.userAgent?.slice(0, 300) ?? null,
      meta.ip?.slice(0, 80) ?? null,
    );
  return token;
}
/** The address the login limit keys on; a proxy that forwards the client sets one of these. */
export function clientIp(request: { headers: Headers }): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local"
  );
}

export function loginUser(
  username: unknown,
  password: unknown,
  ip = "",
  meta: Omit<SessionMeta, "ip"> = {},
) {
  if (
    typeof username !== "string" ||
    username.length > 50 ||
    typeof password !== "string" ||
    password.length > 200
  )
    throw new ApiError("Invalid credentials", 401);
  const db = getDb(),
    // One attempt bucket per address and user: a lockout on one device must not lock the household
    // out of another, while a single address cannot spray many users without meeting its own limit.
    key = ip.trim() ? `${ip.trim()}|${username.toLowerCase()}` : username.toLowerCase(),
    now = Date.now(),
    attempt = db
      .prepare("SELECT failures,blocked_until FROM access_attempts WHERE username=?")
      .get(key) as { failures: number; blocked_until: number } | undefined;
  if (attempt && attempt.blocked_until > now) throw new ApiError("Wait before trying again", 429);
  const user = db
    .prepare("SELECT id,password_hash FROM app_users WHERE username=? AND disabled=0")
    .get(username.toLowerCase()) as { id: number; password_hash: string } | undefined;
  const parsed = parsePasswordHash(user?.password_hash ?? `0:${"0".repeat(32)}:${"0".repeat(128)}`);
  const candidate = scryptSync(password, parsed.salt, 64, scryptOptions(parsed.n));
  const stored = Buffer.from(parsed.hash, "hex");
  const valid = stored.length === candidate.length && timingSafeEqual(candidate, stored);
  if (!user || !valid) {
    const failures = (attempt?.failures ?? 0) + 1;
    db.prepare(
      "INSERT INTO access_attempts(username,failures,blocked_until) VALUES (?,?,?) ON CONFLICT(username) DO UPDATE SET failures=excluded.failures,blocked_until=excluded.blocked_until",
    ).run(key, failures, failures >= 5 ? now + 15 * 60 * 1000 : 0);
    throw new ApiError("Invalid credentials", 401);
  }
  db.prepare("DELETE FROM access_attempts WHERE username=?").run(key);
  // A good login is the only moment the plaintext is available to move a legacy hash to the new cost.
  // The conditional update never overwrites a concurrent password change; a failure leaves login valid.
  if (parsed.legacy) {
    try {
      db.prepare("UPDATE app_users SET password_hash=? WHERE id=? AND password_hash=?").run(
        hashPassword(password),
        user.id,
        user.password_hash,
      );
    } catch {
      // Best effort: the old hash still verifies at its recorded cost.
    }
  }
  return newSession(user.id, { ...meta, ip });
}
export function endUserSession(request: Request) {
  const token = cookieToken(request);
  if (token) getDb().prepare("DELETE FROM user_sessions WHERE token_hash=?").run(digest(token));
}
/** Fail closed for every API not explicitly supported for household members. */
export function allowedMemberRoute(path: string, method: string, role: "viewer" | "editor") {
  if (
    /^\/api\/access(\/|$)/.test(path) ||
    (path === "/api/workspaces" && method === "GET") ||
    path === "/api/preferences"
  )
    return true;
  if (/^\/api\/pip(\/|$)/.test(path)) {
    if (path === "/api/pip/data" && method === "DELETE") return false;
    return true;
  }
  const reads =
    /^\/api\/(home|summary|cash-ahead|balance-forecast|control|plan|assets|fi|overview|recap|resilience|wellbeing|suggestions|insights|periodic|budgets|categories|transactions|trash|payees|reconciliation|reports|alerts|trackers|insurance|planned|notifications|pivot|calendar|today|inbox|business\/(profile|vat))(\/|$)/;
  if (/^\/api\/import(\/|$)/.test(path)) return method === "GET" || role === "editor";
  if (method === "GET") return reads.test(path);
  if (role !== "editor") return false;
  return /^\/api\/(control|plan|periodic|budgets|categories|transactions|trash|payees|reconciliation|reports|alerts|trackers|insurance|planned|calendar|inbox|business\/(profile|vat))(\/|$)/.test(
    path,
  );
}

export interface UserSessionView {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  userAgent: string | null;
  ip: string | null;
  current: boolean;
}

/** The current sign-in's own devices; never another user's sessions. */
export function listUserSessions(request: Request, user: AppUser): UserSessionView[] {
  const current = digest(cookieToken(request) ?? "");
  const rows = getDb()
    .prepare(
      `SELECT token_hash AS id, created_at AS createdAt, last_seen_at AS lastSeenAt,
              expires_at AS expiresAt, user_agent AS userAgent, ip
       FROM user_sessions WHERE user_id = ? AND expires_at > datetime('now')
       ORDER BY COALESCE(last_seen_at, created_at) DESC`,
    )
    .all(user.id) as Omit<UserSessionView, "current">[];
  return rows.map((row) => ({ ...row, current: row.id === current }));
}

/** Immediate revocation: the cookie stops verifying on the next request. */
export function revokeUserSession(
  request: Request,
  user: AppUser,
  id: string,
): { removed: boolean; wasCurrent: boolean } {
  if (!/^[0-9a-f]{64}$/.test(id)) return { removed: false, wasCurrent: false };
  const current = digest(cookieToken(request) ?? "");
  const removed =
    getDb()
      .prepare("DELETE FROM user_sessions WHERE token_hash = ? AND user_id = ?")
      .run(id, user.id).changes > 0;
  return { removed, wasCurrent: removed && id === current };
}

export function revokeOtherSessions(request: Request, user: AppUser): number {
  const current = digest(cookieToken(request) ?? "");
  return getDb()
    .prepare("DELETE FROM user_sessions WHERE user_id = ? AND token_hash <> ?")
    .run(user.id, current).changes;
}
