import "server-only";

import { getDb } from "@/server/db";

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

export function sourceFreshness(workspaceId: number, now: Date = new Date()): SourceFreshnessRow[] {
  const db = getDb();
  const providers = db
    .prepare(
      `SELECT provider FROM bank_credentials WHERE workspace_id = ?
       UNION
       SELECT provider FROM sync_runs WHERE workspace_id = ?
       ORDER BY provider`,
    )
    .all(workspaceId, workspaceId) as { provider: string }[];

  const successStatement = db.prepare(
    `SELECT completed_at AS completedAt, started_at AS startedAt
     FROM sync_runs
     WHERE workspace_id = ? AND provider = ? AND status = 'completed'
     ORDER BY COALESCE(completed_at, started_at) DESC LIMIT 1`,
  );
  const healthStatement = db.prepare(
    `SELECT ph.last_error_code AS lastErrorCode, ph.cooldown_until AS cooldownUntil
     FROM provider_health ph
     JOIN bank_credentials bc ON bc.id = ph.credential_id
     WHERE bc.workspace_id = ? AND bc.provider = ?`,
  );

  const nowMs = now.getTime();
  return providers.map(({ provider }) => {
    const success = successStatement.get(workspaceId, provider) as
      { completedAt: string | null; startedAt: string | null } | undefined;
    const successAt = success?.completedAt ?? success?.startedAt ?? null;
    const successMs = parseDbTime(successAt);

    const healthRows = healthStatement.all(workspaceId, provider) as {
      lastErrorCode: string | null;
      cooldownUntil: string | null;
    }[];
    const cooldownMs = Math.max(...healthRows.map((row) => parseDbTime(row.cooldownUntil) ?? 0));
    const lastErrorCode = healthRows.find((row) => row.lastErrorCode)?.lastErrorCode ?? null;

    const ageHours =
      successMs == null
        ? null
        : Math.max(0, Math.round(((nowMs - successMs) / 3_600_000) * 10) / 10);
    const coolingDown = cooldownMs != null && cooldownMs > nowMs;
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
