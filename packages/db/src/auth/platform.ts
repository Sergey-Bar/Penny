import crypto from "node:crypto";
import { DomainError } from "../runtime/errors";
import { consumeRateLimit } from "../runtime/rate-limit";
import {
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  normalizeRecoveryCode,
  otpauthUrl,
  packTotpSecret,
  unpackTotpSecret,
  verifyTotp,
} from "./totp";
import type { SqlClient } from "../runtime/types";

export const USER_COOKIE = "penny-user";
const SCRYPT_COST = 17;
const SCRYPT_MIN = 14;
const SCRYPT_MAX = 17;
const DUMMY_SALT = "00000000000000000000000000000000";
const DUMMY_HASH = "00".repeat(64);
const IP_MAX_FAILURES = 10;
const LOCK_SECONDS = 15 * 60;

const digest = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
const scryptOptions = (cost: number) => ({
  N: 2 ** cost,
  r: 8,
  p: 1,
  maxmem: 128 * 2 ** cost * 8 * 2,
});

export function hashPassword(password: string, salt: string): string {
  return `scrypt$${SCRYPT_COST}$${salt}$${crypto.scryptSync(password, salt, 64, scryptOptions(SCRYPT_COST)).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  let cost = SCRYPT_COST;
  let salt = DUMMY_SALT;
  let hash = DUMMY_HASH;
  const [scheme, levelText, storedSalt, storedHash] = stored.split("$");
  if (scheme === "scrypt" && storedSalt && storedHash && Number.isInteger(Number(levelText))) {
    const parsed = Number(levelText);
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
  const actual = crypto.scryptSync(password, salt, 64, scryptOptions(cost));
  return crypto.timingSafeEqual(actual, expected);
}

export interface PlatformUser {
  id: number;
  name: string;
  username: string;
  isAdmin: boolean;
}

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export async function accessEnabledInPostgres(client: SqlClient): Promise<boolean> {
  const row = await client.get<{ enabled: boolean }>(
    "SELECT EXISTS (SELECT 1 FROM app_users) AS enabled",
  );
  return row?.enabled === true;
}

export async function createPlatformUser(
  client: SqlClient,
  input: { name: unknown; username: unknown; password: unknown; admin?: boolean },
): Promise<number> {
  if (
    typeof input.name !== "string" ||
    !input.name.trim() ||
    input.name.length > 60 ||
    typeof input.username !== "string" ||
    !/^[a-zA-Z0-9_.-]{3,50}$/.test(input.username) ||
    typeof input.password !== "string" ||
    input.password.length < 12 ||
    input.password.length > 200
  ) {
    throw new DomainError(
      "Use a name, a 3–50 character username and a password of at least 12 characters",
      "bad_request",
      400,
    );
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPassword(input.password, salt);
  const row = await client.get<{ id: string }>(
    `INSERT INTO app_users (name, username, password_hash, is_admin)
     VALUES ($1, $2, $3, $4) RETURNING id::text AS id`,
    [input.name.trim(), input.username.toLowerCase(), hash, input.admin === true],
  );
  if (!row) throw new DomainError("Unable to create the user", "internal", 500);
  return Number(row.id);
}

export async function createPlatformSession(
  client: SqlClient,
  userId: number,
  meta: SessionMeta = {},
): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const userAgent = meta.userAgent?.slice(0, 300) ?? null;
  const ip = meta.ip?.slice(0, 80) ?? null;
  const known = await client.get(
    `SELECT 1 FROM user_sessions
      WHERE user_id = $1 AND user_agent IS NOT DISTINCT FROM $2 AND ip IS NOT DISTINCT FROM $3
        AND expires_at > now() LIMIT 1`,
    [userId, userAgent, ip],
  );
  await client.query(
    `INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at, last_seen_at, user_agent, ip)
     VALUES ($1, $2, now() + interval '7 days', now(), now(), $3, $4)`,
    [digest(token), userId, userAgent, ip],
  );
  if (!known) {
    await client.query(
      "INSERT INTO access_audit (user_id, action) VALUES ($1, 'login-new-device')",
      [userId],
    );
  }
  return token;
}

export interface VerifiedSession {
  user: PlatformUser;
  expiresAt: string;
}

export async function currentPlatformUser(
  client: SqlClient,
  token: string,
): Promise<VerifiedSession | null> {
  const tokenHash = digest(token);
  const row = await client.get<{
    id: string;
    name: string;
    username: string;
    is_admin: boolean;
    expires_at: Date | string;
  }>(
    `UPDATE user_sessions s
        SET last_seen_at = now()
       FROM app_users u
      WHERE s.token_hash = $1 AND s.expires_at > now() AND u.id = s.user_id AND u.disabled = false
     RETURNING u.id::text AS id, u.name, u.username, u.is_admin, s.expires_at`,
    [tokenHash],
  );
  if (!row) return null;
  return {
    user: {
      id: Number(row.id),
      name: row.name,
      username: row.username,
      isAdmin: row.is_admin === true,
    },
    expiresAt:
      row.expires_at instanceof Date ? row.expires_at.toISOString() : String(row.expires_at),
  };
}

export async function revokePlatformSession(client: SqlClient, token: string): Promise<boolean> {
  const result = await client.query("DELETE FROM user_sessions WHERE token_hash = $1", [
    digest(token),
  ]);
  return (result.rowCount ?? 0) > 0;
}

export async function revokeAllPlatformSessions(
  client: SqlClient,
  userId: number,
  exceptToken?: string,
): Promise<number> {
  const result = exceptToken
    ? await client.query("DELETE FROM user_sessions WHERE user_id = $1 AND token_hash <> $2", [
        userId,
        digest(exceptToken),
      ])
    : await client.query("DELETE FROM user_sessions WHERE user_id = $1", [userId]);
  const removed = result.rowCount ?? 0;
  if (removed > 0) {
    await client.query(
      "INSERT INTO access_audit (user_id, action) VALUES ($1, 'sessions-revoked')",
      [userId],
    );
  }
  return removed;
}

/** Cleans expired sessions; intended for the scheduled maintenance job. */
export async function cleanupExpiredSessions(client: SqlClient): Promise<number> {
  const result = await client.query("DELETE FROM user_sessions WHERE expires_at <= now()");
  return result.rowCount ?? 0;
}

export type MembershipRole = "admin" | "editor" | "viewer";

export async function platformMembershipRole(
  client: SqlClient,
  user: PlatformUser,
  workspaceId: number | string,
): Promise<MembershipRole | null> {
  const workspace = String(workspaceId);
  if (!/^\d+$/.test(workspace)) return null;
  const exists = await client.get("SELECT 1 FROM workspaces WHERE id = $1", [workspace]);
  if (!exists) return null;
  if (user.isAdmin) return "admin";
  const row = await client.get<{ role: "viewer" | "editor" }>(
    "SELECT role FROM workspace_members WHERE user_id = $1 AND workspace_id = $2",
    [user.id, workspace],
  );
  return row?.role ?? null;
}

export async function defaultPlatformWorkspace(
  client: SqlClient,
  user: PlatformUser,
): Promise<string | null> {
  const row = user.isAdmin
    ? await client.get<{ id: string }>("SELECT id::text AS id FROM workspaces ORDER BY id LIMIT 1")
    : await client.get<{ id: string }>(
        `SELECT workspace_id::text AS id FROM workspace_members
          WHERE user_id = $1 ORDER BY workspace_id LIMIT 1`,
        [user.id],
      );
  return row?.id ?? null;
}

export async function addWorkspaceMember(
  client: SqlClient,
  userId: number,
  workspaceId: number | string,
  role: "viewer" | "editor",
): Promise<void> {
  await client.query(
    `INSERT INTO workspace_members (user_id, workspace_id, role) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, workspace_id) DO UPDATE SET role = EXCLUDED.role`,
    [userId, String(workspaceId), role],
  );
}

export async function removeWorkspaceMember(
  client: SqlClient,
  userId: number,
  workspaceId: number | string,
): Promise<void> {
  await client.query("DELETE FROM workspace_members WHERE user_id = $1 AND workspace_id = $2", [
    userId,
    String(workspaceId),
  ]);
}

export type AuthenticationResult =
  { user: PlatformUser; token: string } | { challenge: string; userId: number };

export async function authenticatePlatformUser(
  client: SqlClient,
  input: { username: unknown; password: unknown; ip?: string; meta?: SessionMeta },
): Promise<AuthenticationResult> {
  const { username, password } = input;
  const ip = (input.ip ?? "local").slice(0, 64) || "local";
  if (
    typeof username !== "string" ||
    username.length > 50 ||
    typeof password !== "string" ||
    password.length > 200
  ) {
    throw new DomainError("Invalid credentials", "unauthorized", 401);
  }
  const key = username.toLowerCase();
  const ipBucket = await consumeRateLimit(client, {
    scope: "auth:ip",
    key: ip,
    limit: 60,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipBucket.allowed) {
    throw new DomainError("Wait before trying again", "rate_limited", 429, {
      retryable: true,
      details: { retryAfterSeconds: ipBucket.retryAfterSeconds },
    });
  }
  const userBucket = await consumeRateLimit(client, {
    scope: "auth:user",
    key,
    limit: 20,
    windowMs: 15 * 60 * 1000,
  });
  if (!userBucket.allowed) {
    throw new DomainError("Wait before trying again", "rate_limited", 429, {
      retryable: true,
      details: { retryAfterSeconds: userBucket.retryAfterSeconds },
    });
  }
  const now = Math.floor(Date.now() / 1000);
  const attempt = await client.get<{ failures: number; blocked_until: number }>(
    "SELECT failures, blocked_until FROM access_attempts WHERE username = $1",
    [key],
  );
  const ipAttempt = await client.get<{ failures: number; blocked_until: number }>(
    "SELECT failures, blocked_until FROM access_ip_attempts WHERE ip = $1",
    [ip],
  );
  if (attempt && Number(attempt.blocked_until) > now) {
    throw new DomainError("Wait before trying again", "rate_limited", 429, { retryable: true });
  }
  if (ipAttempt && Number(ipAttempt.blocked_until) > now) {
    throw new DomainError("Wait before trying again", "rate_limited", 429, { retryable: true });
  }
  const user = await client.get<{
    id: string;
    name: string;
    username: string;
    password_hash: string;
    is_admin: boolean;
    totp_enabled: boolean;
  }>(
    `SELECT id::text AS id, name, username, password_hash, is_admin, totp_enabled
       FROM app_users WHERE username = $1 AND disabled = false`,
    [key],
  );
  const stored = user?.password_hash ?? `scrypt$${SCRYPT_COST}$${DUMMY_SALT}$${DUMMY_HASH}`;
  const valid = verifyPassword(password, stored);
  if (!user || !valid) {
    const failures =
      (attempt && Number(attempt.blocked_until) > 0 && Number(attempt.blocked_until) <= now
        ? 0
        : Number(attempt?.failures ?? 0)) + 1;
    const ipFailures =
      (ipAttempt && Number(ipAttempt.blocked_until) > 0 && Number(ipAttempt.blocked_until) <= now
        ? 0
        : Number(ipAttempt?.failures ?? 0)) + 1;
    await client.query(
      `INSERT INTO access_attempts (username, failures, blocked_until) VALUES ($1, $2, $3)
       ON CONFLICT (username) DO UPDATE SET failures = EXCLUDED.failures, blocked_until = EXCLUDED.blocked_until`,
      [key, failures, failures >= 5 ? now + LOCK_SECONDS : 0],
    );
    await client.query(
      `INSERT INTO access_ip_attempts (ip, failures, blocked_until) VALUES ($1, $2, $3)
       ON CONFLICT (ip) DO UPDATE SET failures = EXCLUDED.failures, blocked_until = EXCLUDED.blocked_until`,
      [ip, ipFailures, ipFailures >= IP_MAX_FAILURES ? now + LOCK_SECONDS : 0],
    );
    throw new DomainError("Invalid credentials", "unauthorized", 401);
  }
  await client.query("DELETE FROM access_attempts WHERE username = $1", [key]);
  if (!stored.startsWith(`scrypt$${SCRYPT_COST}$`)) {
    await client.query("UPDATE app_users SET password_hash = $1 WHERE id = $2", [
      hashPassword(password, crypto.randomBytes(16).toString("hex")),
      user.id,
    ]);
  }
  const platformUser: PlatformUser = {
    id: Number(user.id),
    name: user.name,
    username: user.username,
    isAdmin: user.is_admin === true,
  };
  if (user.totp_enabled) {
    const challenge = crypto.randomBytes(32).toString("hex");
    await client.query(
      `INSERT INTO two_factor_challenges (token_hash, user_id, ip, expires_at)
       VALUES ($1, $2, $3, now() + interval '5 minutes')`,
      [digest(challenge), user.id, ip],
    );
    return { challenge, userId: platformUser.id };
  }
  // Clear the shared-IP failure counter only after authentication is fully complete: when 2FA is
  // enabled it is cleared in the login-2fa route instead, so a password alone does not reset it.
  await client.query("DELETE FROM access_ip_attempts WHERE ip = $1", [ip]);
  const token = await createPlatformSession(client, platformUser.id, {
    ...input.meta,
    ip,
  });
  return { user: platformUser, token };
}

/** Consumes a single-use two-factor challenge token and returns the user id it belongs to. */
export async function consumeTwoFactorChallengeRow(
  client: SqlClient,
  challenge: string,
  maxAttempts = 5,
): Promise<{ userId: number; ip: string | null } | null> {
  const row = await client.get<{ user_id: string; ip: string | null; attempts: number }>(
    `UPDATE two_factor_challenges
        SET attempts = attempts + 1
      WHERE token_hash = $1 AND expires_at > now() AND attempts < $2
     RETURNING user_id::text AS user_id, ip, attempts`,
    [digest(challenge), maxAttempts],
  );
  if (!row) return null;
  await client.query("DELETE FROM two_factor_challenges WHERE token_hash = $1", [
    digest(challenge),
  ]);
  return { userId: Number(row.user_id), ip: row.ip };
}

export async function checkPlatformPassword(
  client: SqlClient,
  userId: number,
  password: unknown,
): Promise<boolean> {
  if (typeof password !== "string" || password.length > 200) return false;
  const row = await client.get<{ hash: string }>(
    "SELECT password_hash AS hash FROM app_users WHERE id = $1 AND disabled = false",
    [userId],
  );
  return row ? verifyPassword(password, row.hash) : false;
}

export interface PlatformTwoFactorStatus {
  enabled: boolean;
  recoveryCodesLeft: number;
  enabledAt: string | null;
}

function recoveryHashes(stored: string | null): string[] {
  try {
    const parsed = JSON.parse(stored ?? "[]") as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

export async function platformTwoFactorStatus(
  client: SqlClient,
  userId: number,
): Promise<PlatformTwoFactorStatus> {
  const row = await client.get<{
    totp_enabled: boolean;
    totp_recovery: string | null;
    totp_enabled_at: Date | string | null;
  }>("SELECT totp_enabled, totp_recovery, totp_enabled_at FROM app_users WHERE id = $1", [userId]);
  const enabled = row?.totp_enabled === true;
  return {
    enabled,
    recoveryCodesLeft: enabled ? recoveryHashes(row?.totp_recovery ?? null).length : 0,
    enabledAt: enabled
      ? row?.totp_enabled_at instanceof Date
        ? row.totp_enabled_at.toISOString()
        : (row?.totp_enabled_at ?? null)
      : null,
  };
}

export interface PlatformTwoFactorSetup {
  secret: string;
  otpauthUrl: string;
  recoveryCodes: string[];
}

/** Prepares a secret and recovery codes without enabling anything; the secret is encrypted. */
export async function setupPlatformTwoFactor(
  client: SqlClient,
  userId: number,
  username: string,
  key: Buffer,
): Promise<PlatformTwoFactorSetup> {
  const secret = generateTotpSecret();
  const recoveryCodes = generateRecoveryCodes();
  await client.query(
    `UPDATE app_users SET totp_secret = $1, totp_enabled = false, totp_last_step = NULL,
       totp_recovery = $2, totp_enabled_at = NULL WHERE id = $3`,
    [packTotpSecret(secret, key), JSON.stringify(recoveryCodes.map(hashRecoveryCode)), userId],
  );
  return { secret, otpauthUrl: otpauthUrl("Penny", username, secret), recoveryCodes };
}

export async function enablePlatformTwoFactor(
  client: SqlClient,
  userId: number,
  code: string,
  key: Buffer,
): Promise<boolean> {
  const row = await client.get<{ totp_secret: string | null }>(
    "SELECT totp_secret FROM app_users WHERE id = $1 AND disabled = false",
    [userId],
  );
  if (!row?.totp_secret) return false;
  let step: number | null = null;
  try {
    step = verifyTotp(unpackTotpSecret(row.totp_secret, key), code);
  } catch {
    step = null;
  }
  if (step === null) return false;
  await client.query(
    `UPDATE app_users SET totp_enabled = true, totp_last_step = NULL,
       totp_enabled_at = now() WHERE id = $1`,
    [userId],
  );
  return true;
}

export async function disablePlatformTwoFactor(client: SqlClient, userId: number): Promise<void> {
  await client.query(
    `UPDATE app_users SET totp_secret = NULL, totp_enabled = false, totp_last_step = NULL,
       totp_recovery = NULL, totp_enabled_at = NULL WHERE id = $1`,
    [userId],
  );
}

type PlatformSecondFactorResult = "totp" | "recovery" | "invalid";

/** Checks a TOTP code (rejecting replay of the last step) or consumes one recovery code. */
export async function verifyPlatformSecondFactor(
  client: SqlClient,
  userId: number,
  code: string,
  key: Buffer,
  nowMs = Date.now(),
): Promise<PlatformSecondFactorResult> {
  const row = await client.get<{
    totp_secret: string | null;
    totp_enabled: boolean;
    totp_last_step: number | null;
    totp_recovery: string | null;
  }>(
    "SELECT totp_secret, totp_enabled, totp_last_step, totp_recovery FROM app_users WHERE id = $1 AND disabled = false",
    [userId],
  );
  if (!row?.totp_secret || row.totp_enabled !== true) return "invalid";
  let step: number | null = null;
  try {
    step = verifyTotp(unpackTotpSecret(row.totp_secret, key), code, nowMs);
  } catch {
    step = null;
  }
  if (step !== null && (row.totp_last_step == null || step > row.totp_last_step)) {
    await client.query("UPDATE app_users SET totp_last_step = $2 WHERE id = $1", [userId, step]);
    return "totp";
  }
  if (normalizeRecoveryCode(code).length < 8) return "invalid";
  const hashes = recoveryHashes(row.totp_recovery);
  const match = hashes.indexOf(hashRecoveryCode(code));
  if (match < 0) return "invalid";
  hashes.splice(match, 1);
  await client.query("UPDATE app_users SET totp_recovery = $2 WHERE id = $1", [
    userId,
    JSON.stringify(hashes),
  ]);
  return "recovery";
}

export interface PlatformChallengeOutcome {
  userId: number;
  username: string;
  ip: string | null;
}

/**
 * Consumes a two-factor login challenge after checking the code. Five failures invalidate the
 * challenge and block the account for fifteen minutes; a success removes the challenge.
 */
export async function consumePlatformTwoFactorChallenge(
  client: SqlClient,
  challenge: string,
  code: string,
  key: Buffer,
  nowMs = Date.now(),
): Promise<PlatformChallengeOutcome | null> {
  if (!/^[0-9a-f]{64}$/.test(challenge)) return null;
  return client.transaction(async (tx) => {
    const row = await tx.get<{
      user_id: string;
      ip: string | null;
      attempts: number;
      username: string;
    }>(
      `SELECT c.user_id::text AS user_id, c.ip, c.attempts, u.username
         FROM two_factor_challenges c JOIN app_users u ON u.id = c.user_id
        WHERE c.token_hash = $1 AND c.expires_at > now() AND u.disabled = false`,
      [digest(challenge)],
    );
    if (!row) return null;
    const userId = Number(row.user_id);
    const result = await verifyPlatformSecondFactor(tx, userId, code, key, nowMs);
    if (result === "invalid") {
      const attempts = row.attempts + 1;
      if (attempts >= 5) {
        await tx.query("DELETE FROM two_factor_challenges WHERE token_hash = $1", [
          digest(challenge),
        ]);
        const blockedUntil = Math.floor(nowMs / 1000) + 15 * 60;
        await tx.query(
          `INSERT INTO access_attempts (username, failures, blocked_until) VALUES ($1, 5, $2)
           ON CONFLICT (username) DO UPDATE SET failures = 5, blocked_until = EXCLUDED.blocked_until`,
          [row.username.toLowerCase(), blockedUntil],
        );
        await tx.query("INSERT INTO access_audit (user_id, action) VALUES ($1, '2fa-locked')", [
          userId,
        ]);
      } else {
        await tx.query("UPDATE two_factor_challenges SET attempts = $2 WHERE token_hash = $1", [
          digest(challenge),
          attempts,
        ]);
        await tx.query("INSERT INTO access_audit (user_id, action) VALUES ($1, '2fa-failed')", [
          userId,
        ]);
      }
      return null;
    }
    await tx.query("DELETE FROM two_factor_challenges WHERE token_hash = $1", [digest(challenge)]);
    return { userId, username: row.username, ip: row.ip };
  });
}

export async function listPlatformUsers(
  client: SqlClient,
): Promise<
  Array<{ id: number; name: string; username: string; isAdmin: boolean; disabled: boolean }>
> {
  const rows = await client.all<{
    id: string;
    name: string;
    username: string;
    is_admin: boolean;
    disabled: boolean;
  }>("SELECT id::text AS id, name, username, is_admin, disabled FROM app_users ORDER BY id");
  return rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    username: row.username,
    isAdmin: row.is_admin === true,
    disabled: row.disabled === true,
  }));
}

export async function listPlatformMembers(
  client: SqlClient,
): Promise<Array<{ userId: number; workspaceId: number; role: string }>> {
  const rows = await client.all<{ user_id: string; workspace_id: string; role: string }>(
    "SELECT user_id::text AS user_id, workspace_id::text AS workspace_id, role FROM workspace_members ORDER BY workspace_id, user_id",
  );
  return rows.map((row) => ({
    userId: Number(row.user_id),
    workspaceId: Number(row.workspace_id),
    role: row.role,
  }));
}

export async function listPlatformAccessAudit(client: SqlClient): Promise<
  Array<{
    id: number;
    name: string | null;
    action: string;
    workspaceId: number | null;
    createdAt: string;
  }>
> {
  const rows = await client.all<{
    id: string;
    name: string | null;
    action: string;
    workspace_id: string | null;
    created_at: Date | string;
  }>(
    `SELECT a.id::text AS id, u.name, a.action, a.workspace_id::text AS workspace_id, a.created_at
       FROM access_audit a LEFT JOIN app_users u ON u.id = a.user_id
      ORDER BY a.id DESC LIMIT 30`,
  );
  return rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    action: row.action,
    workspaceId: row.workspace_id === null ? null : Number(row.workspace_id),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  }));
}

export async function recordAccessAudit(
  client: SqlClient,
  input: { userId?: number | null; action: string; workspaceId?: number | null },
): Promise<void> {
  await client.query(
    "INSERT INTO access_audit (user_id, action, workspace_id) VALUES ($1, $2, $3)",
    [
      input.userId ?? null,
      input.action,
      input.workspaceId == null ? null : String(input.workspaceId),
    ],
  );
}

export async function getPlatformUserForAdminChange(
  client: SqlClient,
  userId: number,
): Promise<{ id: number; isAdmin: boolean } | null> {
  const row = await client.get<{ id: string; is_admin: boolean }>(
    "SELECT id::text AS id, is_admin FROM app_users WHERE id = $1",
    [userId],
  );
  return row ? { id: Number(row.id), isAdmin: row.is_admin === true } : null;
}

export async function setPlatformMembership(
  client: SqlClient,
  input: { userId: number; workspaceId: number; role: "viewer" | "editor" | "none" },
): Promise<void> {
  if (input.role === "none") {
    await removeWorkspaceMember(client, input.userId, input.workspaceId);
  } else {
    await addWorkspaceMember(client, input.userId, input.workspaceId, input.role);
  }
}
