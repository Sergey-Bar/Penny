import "server-only";

import crypto from "crypto";
import { getDb } from "@/server/db";
import { decrypt, encrypt } from "@/server/lib/encryption";
import {
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  normalizeRecoveryCode,
  otpauthUrl,
  verifyTotp,
} from "@/server/lib/totp";
import { createHash } from "node:crypto";

const ISSUER = "Penny";
const CHALLENGE_MINUTES = 5;
const MAX_CHALLENGE_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

interface TwoFactorRow {
  totpSecret: string | null;
  totpEnabled: number;
  totpLastStep: number | null;
  totpRecovery: string | null;
}

function rowFor(userId: number): TwoFactorRow | undefined {
  return getDb()
    .prepare(
      `SELECT totp_secret AS totpSecret, totp_enabled AS totpEnabled,
              totp_last_step AS totpLastStep, totp_recovery AS totpRecovery
       FROM app_users WHERE id = ? AND disabled = 0`,
    )
    .get(userId) as TwoFactorRow | undefined;
}

function packSecret(secret: string): string {
  const { encrypted, iv, authTag } = encrypt(secret);
  return JSON.stringify({
    e: encrypted.toString("base64"),
    i: iv.toString("base64"),
    t: authTag.toString("base64"),
  });
}

function unpackSecret(stored: string): string {
  const parsed = JSON.parse(stored) as { e: string; i: string; t: string };
  return decrypt({
    encrypted: Buffer.from(parsed.e, "base64"),
    iv: Buffer.from(parsed.i, "base64"),
    authTag: Buffer.from(parsed.t, "base64"),
  });
}

function recoveryHashes(stored: string | null): string[] {
  try {
    const parsed = JSON.parse(stored ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export interface TwoFactorStatus {
  enabled: boolean;
  recoveryCodesLeft: number;
  enabledAt: string | null;
}

export function twoFactorStatus(userId: number): TwoFactorStatus {
  const row = rowFor(userId);
  const enabled = row?.totpEnabled === 1;
  const at = getDb()
    .prepare("SELECT totp_enabled_at AS at FROM app_users WHERE id = ?")
    .get(userId) as { at: string | null } | undefined;
  return {
    enabled,
    recoveryCodesLeft: enabled ? recoveryHashes(row?.totpRecovery ?? null).length : 0,
    enabledAt: enabled ? (at?.at ?? null) : null,
  };
}

export interface SetupResult {
  secret: string;
  otpauthUrl: string;
  recoveryCodes: string[];
}

/**
 * Prepares a secret and recovery codes without enabling anything. The secret stays encrypted and
 * inactive until a valid code proves the authenticator was set up.
 */
export function setupTwoFactor(userId: number, username: string): SetupResult {
  const secret = generateTotpSecret();
  const recoveryCodes = generateRecoveryCodes();
  getDb()
    .prepare(
      `UPDATE app_users SET totp_secret = ?, totp_enabled = 0, totp_last_step = NULL,
         totp_recovery = ?, totp_enabled_at = NULL WHERE id = ?`,
    )
    .run(packSecret(secret), JSON.stringify(recoveryCodes.map(hashRecoveryCode)), userId);
  return {
    secret,
    otpauthUrl: otpauthUrl(ISSUER, username, secret),
    recoveryCodes,
  };
}

export function enableTwoFactor(userId: number, code: string): boolean {
  const row = rowFor(userId);
  if (!row?.totpSecret) return false;
  const step = verifyTotp(unpackSecret(row.totpSecret), code);
  if (step == null) return false;
  getDb()
    .prepare(
      `UPDATE app_users SET totp_enabled = 1, totp_last_step = NULL,
         totp_enabled_at = datetime('now') WHERE id = ?`,
    )
    .run(userId);
  return true;
}

export type SecondFactorResult = "totp" | "recovery" | "invalid";

/**
 * Checks a TOTP code (rejecting a replay of the last accepted step) or consumes one recovery code.
 * Used both by login and by the disable flow.
 */
export function verifySecondFactor(
  userId: number,
  code: string,
  now = Date.now(),
): SecondFactorResult {
  const row = rowFor(userId);
  if (!row?.totpSecret || row.totpEnabled !== 1) return "invalid";
  const step = verifyTotp(unpackSecret(row.totpSecret), code, now);
  if (step != null && (row.totpLastStep == null || step > row.totpLastStep)) {
    getDb().prepare("UPDATE app_users SET totp_last_step = ? WHERE id = ?").run(step, userId);
    return "totp";
  }
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length < 8) return "invalid";
  const hashes = recoveryHashes(row.totpRecovery);
  const match = hashes.indexOf(hashRecoveryCode(code));
  if (match < 0) return "invalid";
  hashes.splice(match, 1);
  getDb()
    .prepare("UPDATE app_users SET totp_recovery = ? WHERE id = ?")
    .run(JSON.stringify(hashes), userId);
  return "recovery";
}

export function disableTwoFactor(userId: number): void {
  getDb()
    .prepare(
      `UPDATE app_users SET totp_secret = NULL, totp_enabled = 0, totp_last_step = NULL,
         totp_recovery = NULL, totp_enabled_at = NULL WHERE id = ?`,
    )
    .run(userId);
}

/** A short-lived, single-use challenge after a correct password. */
export function createTwoFactorChallenge(userId: number, ip: string | null): string {
  const token = crypto.randomBytes(32).toString("hex");
  getDb()
    .prepare(
      `INSERT INTO two_factor_challenges(token_hash, user_id, ip, expires_at)
       VALUES (?, ?, ?, datetime('now', '+${CHALLENGE_MINUTES} minutes'))`,
    )
    .run(digest(token), userId, ip?.slice(0, 80) ?? null);
  return token;
}

export interface ChallengeOutcome {
  userId: number;
  username: string;
  ip: string | null;
}

/**
 * Consumes a challenge after checking its code. Five failures invalidate the challenge and block the
 * account for fifteen minutes; every success also removes the challenge so it cannot be reused.
 */
export function consumeTwoFactorChallenge(
  challenge: string,
  code: string,
): ChallengeOutcome | null {
  if (!/^[0-9a-f]{64}$/.test(challenge)) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT c.user_id AS userId, c.ip, c.attempts, u.username
       FROM two_factor_challenges c JOIN app_users u ON u.id = c.user_id
       WHERE c.token_hash = ? AND c.expires_at > datetime('now') AND u.disabled = 0`,
    )
    .get(digest(challenge)) as
    { userId: number; ip: string | null; attempts: number; username: string } | undefined;
  if (!row) return null;
  const result = verifySecondFactor(row.userId, code);
  if (result === "invalid") {
    const attempts = row.attempts + 1;
    db.transaction(() => {
      if (attempts >= MAX_CHALLENGE_ATTEMPTS) {
        db.prepare("DELETE FROM two_factor_challenges WHERE token_hash = ?").run(digest(challenge));
        db.prepare(
          `INSERT INTO access_attempts(username, failures, blocked_until) VALUES (?, 5, ?)
           ON CONFLICT(username) DO UPDATE SET failures = 5, blocked_until = excluded.blocked_until`,
        ).run(row.username, Date.now() + LOCK_MINUTES * 60_000);
        db.prepare("INSERT INTO access_audit(user_id, action) VALUES (?, '2fa-locked')").run(
          row.userId,
        );
      } else {
        db.prepare("UPDATE two_factor_challenges SET attempts = ? WHERE token_hash = ?").run(
          attempts,
          digest(challenge),
        );
        db.prepare("INSERT INTO access_audit(user_id, action) VALUES (?, '2fa-failed')").run(
          row.userId,
        );
      }
    })();
    return null;
  }
  db.prepare("DELETE FROM two_factor_challenges WHERE token_hash = ?").run(digest(challenge));
  return { userId: row.userId, username: row.username, ip: row.ip };
}

/** Housekeeping for the hourly job: challenges live five minutes. */
export function pruneTwoFactorChallenges(): number {
  return getDb()
    .prepare("DELETE FROM two_factor_challenges WHERE expires_at <= datetime('now')")
    .run().changes;
}
