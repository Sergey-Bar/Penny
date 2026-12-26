import "server-only";

import { loadSourceFreshness } from "@penny/db";
import { v3Database } from "@/server/v3/db";

/**
 * IN-11/SEC-01 source freshness: one answer per configured provider.
 *
 * A success older than 48 hours is stale. A failure with an active cooldown is an error even when
 * an older success exists. A provider that was attempted but never completed is "never", so the
 * screen can say "not synced yet" instead of showing an empty month as if it were real.
 */

export const STALE_AFTER_HOURS = 48;

type SourceState = "fresh" | "stale" | "error" | "never";

export interface SourceFreshnessRow {
  provider: string;
  lastSuccessAt: string | null;
  lastErrorCode: string | null;
  state: SourceState;
  ageHours: number | null;
  staleAfterHours: number;
}

function parseDbTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const normalized = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function sourceFreshness(
  workspaceId: number,
  now: Date = new Date(),
): Promise<SourceFreshnessRow[]> {
  const db = v3Database();
  if (!db) return [];
  const { providers, health } = await loadSourceFreshness(db, String(workspaceId));

  const nowMs = now.getTime();
  return providers.map(({ provider, successAt }) => {
    const successMs = parseDbTime(successAt);

    const healthRows = health.filter((row) => row.provider === provider);
    const cooldownMs = Math.max(0, ...healthRows.map((row) => parseDbTime(row.cooldownUntil) ?? 0));
    const lastErrorCode = healthRows.find((row) => row.lastErrorCode)?.lastErrorCode ?? null;

    const ageHours =
      successMs == null
        ? null
        : Math.max(0, Math.round(((nowMs - successMs) / 3_600_000) * 10) / 10);
    const coolingDown = cooldownMs > nowMs;
    const state: SourceState = coolingDown
      ? "error"
      : successMs == null
        ? "never"
        : ageHours != null && ageHours > STALE_AFTER_HOURS
          ? "stale"
          : "fresh";

    return {
      provider,
      lastSuccessAt: successAt,
      lastErrorCode,
      state,
      ageHours,
      staleAfterHours: STALE_AFTER_HOURS,
    };
  });
}
