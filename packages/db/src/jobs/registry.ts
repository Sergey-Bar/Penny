export interface JobDefinition<T> {
  name: string;
  timeoutSeconds: number;
  retryLimit: number;
  retryDelaySeconds: number;
  retryBackoff: boolean;
  priority: number;
  concurrency: number;
  deadLetter?: string;
  parse: (data: unknown) => T;
}

export interface JobOptions<T = unknown> {
  timeoutSeconds?: number;
  retryLimit?: number;
  retryDelaySeconds?: number;
  retryBackoff?: boolean;
  priority?: number;
  concurrency?: number;
  deadLetter?: string;
  parse?: (data: unknown) => T;
}

const NAME = /^[a-z][a-z0-9_-]{1,60}$/;

/**
 * Declares a typed job: queue name, payload parser, timeout, bounded retry/backoff, priority,
 * concurrency and dead-letter target. The HTTP process only sends; the worker is the source of
 * truth for running and scheduling.
 */
export function defineJob<T>(name: string, options: JobOptions<T> = {}): JobDefinition<T> {
  if (!NAME.test(name)) throw new Error(`[jobs] invalid job name: ${name}`);
  const defaultParse = (data: unknown): T => {
    if (!data || typeof data !== "object") {
      throw new Error(`[jobs] ${name} expects an object payload`);
    }
    return data as T;
  };
  const parse = options.parse ?? defaultParse;
  return {
    name,
    timeoutSeconds: options.timeoutSeconds ?? 300,
    retryLimit: options.retryLimit ?? 5,
    retryDelaySeconds: options.retryDelaySeconds ?? 5,
    retryBackoff: options.retryBackoff ?? true,
    priority: options.priority ?? 0,
    concurrency: options.concurrency ?? 1,
    deadLetter: options.deadLetter,
    parse,
  };
}

export interface OutboxDispatchPayload {
  limit?: number;
}

export interface MaintenancePayload {
  target: "sessions" | "idempotency" | "rate_limits" | "analyze";
  workspaceId?: string;
}

function parseObject(data: unknown, name: string): Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(`[jobs] ${name} expects an object payload`);
  }
  return data as Record<string, unknown>;
}

export const outboxDispatchJob = defineJob<OutboxDispatchPayload>("outbox_dispatch", {
  timeoutSeconds: 60,
  retryLimit: 3,
  retryDelaySeconds: 5,
  concurrency: 1,
  deadLetter: "dead_letter",
  parse: (data) => {
    const object = parseObject(data, "outbox_dispatch");
    const limit = object.limit;
    if (
      limit !== undefined &&
      (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1)
    ) {
      throw new Error("[jobs] outbox_dispatch limit must be a positive integer");
    }
    return { limit: limit as number | undefined };
  },
});

export const maintenanceJob = defineJob<MaintenancePayload>("maintenance", {
  timeoutSeconds: 600,
  retryLimit: 3,
  retryDelaySeconds: 30,
  concurrency: 1,
  deadLetter: "dead_letter",
  parse: (data) => {
    const object = parseObject(data, "maintenance");
    const target = object.target;
    if (
      target !== "sessions" &&
      target !== "idempotency" &&
      target !== "rate_limits" &&
      target !== "analyze"
    ) {
      throw new Error("[jobs] maintenance target is invalid");
    }
    return {
      target,
      workspaceId: typeof object.workspaceId === "string" ? object.workspaceId : undefined,
    };
  },
});

interface BackupRunPayload {
  reason?: string;
}

export const backupRunJob = defineJob<BackupRunPayload>("backup_run", {
  timeoutSeconds: 900,
  retryLimit: 2,
  retryDelaySeconds: 60,
  concurrency: 1,
  deadLetter: "dead_letter",
  parse: (data) => {
    const object = parseObject(data, "backup_run");
    if (object.reason !== undefined && typeof object.reason !== "string") {
      throw new Error("[jobs] backup_run reason must be a string");
    }
    return { reason: object.reason as string | undefined };
  },
});

export const restoreDrillJob = defineJob<Record<string, never>>("restore_drill", {
  timeoutSeconds: 900,
  retryLimit: 1,
  retryDelaySeconds: 60,
  concurrency: 1,
  deadLetter: "dead_letter",
  parse: (data) => {
    parseObject(data, "restore_drill");
    return {};
  },
});

export interface ExportBundlePayload {
  jobId: number;
  workspaceId: string;
  requestedBy?: string;
}

export const exportBundleJob = defineJob<ExportBundlePayload>("export_bundle", {
  timeoutSeconds: 900,
  retryLimit: 2,
  retryDelaySeconds: 60,
  concurrency: 1,
  deadLetter: "dead_letter",
  parse: (data) => {
    const object = parseObject(data, "export_bundle");
    const jobId = Number(object.jobId);
    const workspaceId = typeof object.workspaceId === "string" ? object.workspaceId : "";
    if (!Number.isInteger(jobId) || jobId <= 0)
      throw new Error("[jobs] export_bundle jobId must be a positive integer");
    if (!/^\d+$/.test(workspaceId))
      throw new Error("[jobs] export_bundle workspaceId must be numeric text");
    if (object.requestedBy !== undefined && typeof object.requestedBy !== "string")
      throw new Error("[jobs] export_bundle requestedBy must be a string");
    return {
      jobId,
      workspaceId,
      requestedBy: object.requestedBy as string | undefined,
    };
  },
});

export const jobRegistry: JobDefinition<unknown>[] = [
  outboxDispatchJob as JobDefinition<unknown>,
  maintenanceJob as JobDefinition<unknown>,
  backupRunJob as JobDefinition<unknown>,
  restoreDrillJob as JobDefinition<unknown>,
  exportBundleJob as JobDefinition<unknown>,
];

export function findJobDefinition(name: string): JobDefinition<unknown> | undefined {
  return jobRegistry.find((job) => job.name === name);
}

/** Standard worker-only schedules: enqueue work, never run timers in the HTTP process. */
export const JOB_SCHEDULES = [
  { name: outboxDispatchJob.name, cron: "* * * * *", data: { limit: 25 } },
  { name: maintenanceJob.name, cron: "5 * * * *", data: { target: "sessions" } },
  { name: maintenanceJob.name, cron: "15 * * * *", data: { target: "rate_limits" } },
  { name: maintenanceJob.name, cron: "25 * * * *", data: { target: "idempotency" } },
  { name: backupRunJob.name, cron: "15 3 * * *", data: { reason: "scheduled" } },
  { name: restoreDrillJob.name, cron: "30 4 * * 0", data: {} },
] as const;
