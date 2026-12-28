import "server-only";

import { z } from "zod";
import { registerJobHandler } from "@/server/jobs/registry";
import { getDb } from "@/server/db";
import { checkIntegrity, repairIntegrity } from "@/server/finance/integrity";
import { requireV3Database } from "@/server/v3/db";
import { runHourlySnapshot } from "@/server/lib/hourly-backup";
import { backupDue, getAutoBackupConfig, runAutoBackup } from "@/server/lib/auto-backup";
import { pruneIdempotencyKeys } from "@/server/lib/http/idempotency";
import { pruneExpiredLocks } from "@/server/jobs/locks";
import { logEvent } from "@/server/lib/log";
import { prunePipRetention } from "@/server/pip/repository";
import { pruneTwoFactorChallenges } from "@/server/lib/two-factor";

const workspacePayload = z.object({
  workspaceId: z.number().int().positive().optional(),
});

function workspaceFrom(
  payload: Record<string, unknown>,
  jobWorkspace: number | null,
): number | null {
  const value = payload.workspaceId ?? jobWorkspace;
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

export const TRASH_RETENTION_DAYS = 90;
export const PARSE_RETENTION_DAYS = 30;

/**
 * DB-08: the database part of retention. Trash older than 90 days is purged, and the raw parse
 * payload of an import older than 30 days is cleared while the batch metadata stays for history.
 */
export function purgeDatabaseRetention(db: ReturnType<typeof getDb>) {
  const parseBatches = db
    .prepare(
      `UPDATE import_batches
       SET mapping_json = NULL, header_json = NULL, updated_at = datetime('now')
       WHERE created_at < datetime('now', ?) AND (mapping_json IS NOT NULL OR header_json IS NOT NULL)`,
    )
    .run(`-${PARSE_RETENTION_DAYS} days`).changes;
  const parseRows = db
    .prepare(
      `UPDATE import_batch_rows
       SET raw_json = NULL
       WHERE raw_json IS NOT NULL
         AND batch_id IN (SELECT id FROM import_batches WHERE created_at < datetime('now', ?))`,
    )
    .run(`-${PARSE_RETENTION_DAYS} days`).changes;
  return {
    trash: db
      .prepare(
        `DELETE FROM transactions
         WHERE deleted_at IS NOT NULL AND deleted_at < datetime('now', ?)`,
      )
      .run(`-${TRASH_RETENTION_DAYS} days`).changes,
    parseBatches,
    parseRows,
    metrics: db.prepare("DELETE FROM metrics_daily WHERE day < date('now', '-90 days')").run()
      .changes,
    audit: db.prepare("DELETE FROM audit_log WHERE created_at < datetime('now', '-180 days')").run()
      .changes,
    jobs: db
      .prepare(
        `DELETE FROM jobs
         WHERE status IN ('succeeded', 'cancelled')
           AND completed_at IS NOT NULL
           AND completed_at < datetime('now', '-7 days')`,
      )
      .run().changes,
  };
}

export function registerMaintenanceJobHandlers(): void {
  registerJobHandler("backup.check", {
    lane: "maintenance",
    priority: 10,
    maxAttempts: 3,
    retryDelaysMs: [15_000, 60_000, 300_000],
    payloadSchema: z.object({}),
    async run(context) {
      await pruneTwoFactorChallenges();
      const local = runHourlySnapshot();
      const config = getAutoBackupConfig();
      let portable: "ok" | "due" | "locked" | "disabled" | "error" = "disabled";
      if (config.enabled) {
        // Same due check as the non-durable tick: a saved "locked" status is retried, since
        // runAutoBackup records "locked" again while the app stays locked.
        if (backupDue(config.status === "ok" ? config.lastAt : null, config.frequency)) {
          const result = runAutoBackup();
          portable =
            result.status === "ok" ? "ok" : result.status === "locked" ? "locked" : "error";
        } else portable = "ok";
      }
      context.saveState({ local: local.status, portable, checkedAt: new Date().toISOString() });
      logEvent("backup.check", { local: local.status, portable });
    },
  });

  registerJobHandler("integrity.check", {
    lane: "critical",
    priority: 40,
    maxAttempts: 3,
    retryDelaysMs: [5 * 60_000, 30 * 60_000, 120 * 60_000],
    payloadSchema: workspacePayload,
    async run(context) {
      const workspaceId = workspaceFrom(context.payload, context.job.workspace_id);
      const report = await checkIntegrity(requireV3Database(), workspaceId);
      context.saveState({ report });
      if (!context.shadow && !report.ok) {
        context.emit("integrity-suggestions", { report });
      }
      logEvent("integrity.check", {
        workspaceId: workspaceId ?? "all",
        ok: report.ok,
        foreignKeys: report.foreignKeyViolations,
        duplicates: report.duplicateGroups,
        splits: report.splitSumMismatches,
      });
    },
  });

  registerJobHandler("repair.data", {
    lane: "critical",
    priority: 10,
    maxAttempts: 3,
    retryDelaysMs: [15_000, 60_000, 300_000],
    payloadSchema: workspacePayload,
    async run(context) {
      const workspaceId = workspaceFrom(context.payload, context.job.workspace_id);
      if (context.shadow) {
        const report = await checkIntegrity(requireV3Database(), workspaceId);
        context.saveState({ shadowReport: report });
        return;
      }
      const repaired = await repairIntegrity(requireV3Database(), workspaceId);
      context.saveState({ repaired });
      logEvent("integrity.repair", {
        workspaceId: workspaceId ?? "all",
        accountIds: repaired.accountIds,
        categoryClears: repaired.categoryClears,
        stalePending: repaired.stalePending,
      });
    },
  });

  registerJobHandler("maintenance.cleanup", {
    lane: "maintenance",
    priority: 70,
    maxAttempts: 3,
    retryDelaysMs: [15_000, 60_000, 300_000],
    payloadSchema: z.object({}),
    async run(context) {
      const db = getDb();
      const pip = await prunePipRetention();
      const pruned = {
        idempotency: await pruneIdempotencyKeys(),
        locks: pruneExpiredLocks(),
        pipMessages: pip.messages,
        pipMemory: pip.memory,
        pipRuns: pip.runs,
        pipBriefings: pip.briefings,
        pipEvaluations: pip.evaluations,
        ...purgeDatabaseRetention(db),
      };
      context.saveState({ pruned });
      logEvent("maintenance.cleanup", pruned);
    },
  });
}
