import "server-only";

import {
  listProviderHealth,
  providerCooldownUntil,
  saveProviderFailure,
  saveProviderSuccess,
} from "@penny/db";
import { v3Database } from "@/server/v3/db";

export type ProviderErrorCode =
  "auth" | "two_factor" | "network" | "rate_limit" | "site_changed" | "timeout" | "unknown";

const COOLDOWN_MS = 24 * 60 * 60_000;

export function classifyProviderError(message: string): ProviderErrorCode {
  const text = message.toLowerCase();
  if (/timeout|timed out|deadline/.test(text)) return "timeout";
  if (/rate.?limit|too many requests|429|try again later|busy/.test(text)) return "rate_limit";
  if (/site.?changed|unexpected|selector|layout|updated the site|not found/.test(text))
    return "site_changed";
  if (/two.?factor|otp|verification code|2fa|sms|code/.test(text)) return "two_factor";
  if (/password|credentials|login|unauthori[sz]ed|forbidden|401|403|auth/.test(text)) return "auth";
  if (/network|econn|enotfound|socket|dns|fetch failed|connection/.test(text)) return "network";
  return "unknown";
}

function sqlTime(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace("T", " ");
}

export async function isProviderCoolingDown(
  workspaceId: number,
  credentialId: number,
): Promise<boolean> {
  const db = v3Database();
  if (!db) return false;
  const until = await providerCooldownUntil(db, String(workspaceId), credentialId);
  if (!until) return false;
  return until > sqlTime(Date.now());
}

export async function recordProviderFailure(
  workspaceId: number,
  credentialId: number,
  code: ProviderErrorCode,
): Promise<void> {
  const db = v3Database();
  if (!db) return;
  const cooldown = ["auth", "two_factor", "site_changed"].includes(code);
  const until = cooldown ? sqlTime(Date.now() + COOLDOWN_MS) : null;
  await saveProviderFailure(db, String(workspaceId), credentialId, until, code);
}

export async function recordProviderSuccess(
  workspaceId: number,
  credentialId: number,
): Promise<void> {
  const db = v3Database();
  if (!db) return;
  await saveProviderSuccess(db, String(workspaceId), credentialId);
}

export interface ProviderHealthRow {
  workspaceId: number;
  credentialId: number;
  consecutiveFailures: number;
  cooldownUntil: string | null;
  lastErrorCode: string | null;
}

export async function providerHealth(workspaceId: number): Promise<ProviderHealthRow[]> {
  const db = v3Database();
  if (!db) return [];
  return listProviderHealth(db, String(workspaceId));
}
