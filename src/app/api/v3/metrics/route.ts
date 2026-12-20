import { NextResponse } from "next/server";
import {
  latestBackupAgeSeconds,
  latestWorkerHeartbeat,
  outboxStats,
  type SqlClient,
} from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { renderPrometheusMetrics, setGauge } from "@/server/v3/ops/metrics";
import { requireOpsAdmin } from "@/server/lib/ops-auth";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

interface JobCountRow {
  name: string;
  state: string;
  count: string;
}

async function collectDatabaseGauges(db: SqlClient): Promise<void> {
  try {
    const heartbeat = await latestWorkerHeartbeat(db);
    setGauge("v3_worker_heartbeat_age_seconds", heartbeat?.ageSeconds ?? -1, {
      kind: heartbeat?.kind ?? "none",
    });
  } catch {
    // A partial schema shows up in readiness; metrics stay best-effort.
  }
  try {
    const stats = await outboxStats(db);
    setGauge("v3_outbox_events_pending", stats.pending);
    setGauge("v3_outbox_events_dead", stats.dead);
    setGauge("v3_outbox_oldest_pending_seconds", stats.oldestPendingSeconds ?? -1);
  } catch {
    // Same as above.
  }
  try {
    const backupAge = await latestBackupAgeSeconds(db);
    setGauge("v3_last_verified_backup_age_seconds", backupAge ?? -1);
  } catch {
    // Same as above.
  }
  try {
    const rows = await db.all<JobCountRow>(
      "SELECT name, state, count(*)::text AS count FROM pgboss.job GROUP BY name, state",
    );
    for (const row of rows) {
      setGauge("v3_pgboss_jobs", Number(row.count), {
        queue: row.name.slice(0, 60),
        outcome: row.state.slice(0, 30),
      });
    }
  } catch {
    // pgboss schema does not exist until the worker has started.
  }
}

/**
 * Protected v3 metrics: admin only (or the ops token). Combines this process's HTTP histograms
 * with database-derived gauges shared across API/worker processes (worker heartbeat, outbox
 * depth, backup age, pg-boss job states). Labels are route/status/queue/class only; no
 * household value can reach this output.
 */
export const GET = defineRoute({
  route: "v3/metrics",
  method: "GET",
  workspace: "none",
  requiresDatabase: false,
  handler: async ({ request }) => {
    requireOpsAdmin(request);
    const db = v3Database();
    if (db) await collectDatabaseGauges(db);
    const body = renderPrometheusMetrics();
    return new NextResponse(body, {
      status: 200,
      headers: {
        "content-type": "text/plain; version=0.0.4; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  },
});
