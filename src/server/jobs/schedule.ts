import "server-only";

import { getBackendMode, isBackendActive } from "@/server/lib/backend-mode";
import { isPipEnabled } from "@/server/lib/pip-mode";
import { israelToday } from "@/server/lib/date-utils";
import { enqueueJob } from "./queue";
import type { EnqueueJobInput } from "./types";
import { logError, logEvent } from "@/server/lib/log";
import { isDemoWorkspace } from "@/server/demo/workspace";
import { v3Database } from "@/server/v3/db";
import { getDb } from "@/server/db";

const MINUTE_MS = 60_000;
const BRIEFING_HOUR = 8;
const israelHourFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jerusalem",
  hour: "2-digit",
  hourCycle: "h23",
});
const israelHour = (now: number) => Number(israelHourFormat.format(new Date(now)));

interface ScheduleState {
  timer: ReturnType<typeof setInterval> | null;
}

declare global {
  var __pennyBackendSchedule: ScheduleState | undefined;
}

function state(): ScheduleState {
  globalThis.__pennyBackendSchedule ??= { timer: null };
  return globalThis.__pennyBackendSchedule;
}

/** Queues one job and returns 1 when it was newly created. */
async function enqueueOne(
  client: import("@penny/db").SqlClient | null,
  input: EnqueueJobInput,
): Promise<number> {
  const result = client ? await enqueueJob(client, input) : await enqueueJob(input);
  return result.created ? 1 : 0;
}

/** Queue the recurring maintenance jobs, one idempotency key per bucket. */
export async function enqueueScheduledJobs(now = Date.now()): Promise<number> {
  if (!isBackendActive()) return 0;
  const day = israelToday();
  const hourBucket = new Date(now).toISOString().slice(0, 13);
  const client = v3Database();
  const workspaces = client
    ? await client.all<{ id: number }>("SELECT id FROM workspaces WHERE NOT is_demo ORDER BY id")
    : (getDb().prepare("SELECT id FROM workspaces WHERE is_demo = 0 ORDER BY id").all() as {
        id: number;
      }[]);
  let enqueued = 0;
  enqueued += await enqueueOne(client, {
    type: "backup.check",
    idempotencyKey: `backup.check:${hourBucket}`,
    payload: {},
  });
  enqueued += await enqueueOne(client, {
    type: "maintenance.cleanup",
    idempotencyKey: `maintenance.cleanup:${day}`,
    payload: {},
  });
  for (const workspace of workspaces) {
    if (getBackendMode(workspace.id) === "off") continue;
    enqueued += await enqueueOne(client, {
      workspaceId: workspace.id,
      type: "integrity.check",
      idempotencyKey: `integrity.check:${workspace.id}:${day}`,
      payload: { workspaceId: workspace.id },
    });
    enqueued += await enqueueOne(client, {
      workspaceId: workspace.id,
      type: "intelligence.refresh",
      idempotencyKey: `intelligence.refresh:${workspace.id}:${day}`,
      payload: { workspaceId: workspace.id, asOf: day },
    });
    if (isPipEnabled(workspace.id) && israelHour(now) >= BRIEFING_HOUR) {
      enqueued += await enqueueOne(client, {
        workspaceId: workspace.id,
        type: "pip.briefing",
        idempotencyKey: `pip.briefing:${workspace.id}:${day}`,
        payload: { workspaceId: workspace.id, asOf: day },
      });
    }
  }
  return enqueued;
}

/** Per-workspace one-offs enqueued when durable mode is switched on. */
export async function enqueueWorkspaceEnablement(workspaceId: number): Promise<void> {
  if (isDemoWorkspace(workspaceId)) return;
  const day = israelToday();
  const client = v3Database();
  const enqueue = (input: EnqueueJobInput) =>
    client ? enqueueJob(client, input) : enqueueJob(input);
  await enqueue({
    workspaceId,
    type: "reclassify.workspace",
    idempotencyKey: `reclassify.workspace:${workspaceId}:enable`,
    payload: { workspaceId },
  });
  await enqueue({
    workspaceId,
    type: "integrity.check",
    idempotencyKey: `integrity.check:${workspaceId}:${day}`,
    payload: { workspaceId },
  });
  await enqueue({
    workspaceId,
    type: "intelligence.refresh",
    idempotencyKey: `intelligence.refresh:${workspaceId}:${day}`,
    payload: { workspaceId, asOf: day },
  });
}

export function initBackendSchedules(): void {
  const worker = state();
  if (worker.timer) return;
  const tick = async () => {
    try {
      const count = await enqueueScheduledJobs();
      if (count > 0) logEvent("jobs.scheduled", { enqueued: count });
    } catch (error) {
      logError("jobs/schedule", error);
    }
  };
  void tick();
  worker.timer = setInterval(() => {
    void tick();
  }, MINUTE_MS);
  worker.timer.unref?.();
}
