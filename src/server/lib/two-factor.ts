import "server-only";

import crypto from "node:crypto";
import {
  consumePlatformTwoFactorChallenge,
  disablePlatformTwoFactor,
  enablePlatformTwoFactor,
  platformTwoFactorStatus,
  setupPlatformTwoFactor,
  verifyPlatformSecondFactor,
  type PlatformTwoFactorSetup,
  type PlatformTwoFactorStatus,
} from "@penny/db";
import { platformDataKey } from "@/server/v3/auth/data-key";
import { requireV3Database } from "@/server/v3/db";

const CHALLENGE_MINUTES = 5;
const digest = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

export type TwoFactorStatus = PlatformTwoFactorStatus;
export type SetupResult = PlatformTwoFactorSetup;
export type SecondFactorResult = "totp" | "recovery" | "invalid";

export async function twoFactorStatus(userId: number): Promise<TwoFactorStatus> {
  return platformTwoFactorStatus(requireV3Database(), userId);
}

export async function setupTwoFactor(userId: number, username: string): Promise<SetupResult> {
  return setupPlatformTwoFactor(requireV3Database(), userId, username, platformDataKey());
}

export async function enableTwoFactor(userId: number, code: string): Promise<boolean> {
  return enablePlatformTwoFactor(requireV3Database(), userId, code, platformDataKey());
}

export async function verifySecondFactor(
  userId: number,
  code: string,
  now = Date.now(),
): Promise<SecondFactorResult> {
  return verifyPlatformSecondFactor(requireV3Database(), userId, code, platformDataKey(), now);
}

export async function disableTwoFactor(userId: number): Promise<void> {
  return disablePlatformTwoFactor(requireV3Database(), userId);
}

/** A short-lived, single-use challenge after a correct password. */
export async function createTwoFactorChallenge(userId: number, ip: string | null): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  await requireV3Database().query(
    `INSERT INTO two_factor_challenges (token_hash, user_id, ip, expires_at)
     VALUES ($1, $2, $3, now() + interval '${CHALLENGE_MINUTES} minutes')`,
    [digest(token), userId, ip?.slice(0, 80) ?? null],
  );
  return token;
}

export interface ChallengeOutcome {
  userId: number;
  username: string;
  ip: string | null;
}

export async function consumeTwoFactorChallenge(
  challenge: string,
  code: string,
): Promise<ChallengeOutcome | null> {
  const outcome = await consumePlatformTwoFactorChallenge(
    requireV3Database(),
    challenge,
    code,
    platformDataKey(),
  );
  if (!outcome) return null;
  return {
    userId: outcome.userId,
    username: await requireV3Database()
      .get<{ username: string }>("SELECT username FROM app_users WHERE id = $1", [outcome.userId])
      .then((row) => row?.username ?? ""),
    ip: outcome.ip,
  };
}

export async function pruneTwoFactorChallenges(): Promise<number> {
  const result = await requireV3Database().query(
    "DELETE FROM two_factor_challenges WHERE expires_at <= now()",
  );
  return result.rowCount ?? 0;
}
