import "server-only";

import { getJobHandler } from "./registry";
import type { JobLane, JobRow, JobStatus, EnqueueJobInput } from "./types";
import type { SqlClient } from "@penny/db";
import { sqlTime } from "./locks";
import * as legacy from "./queue-legacy";
import { v3Database } from "@/server/v3/db";

// PostgreSQL timestamptz parameters must carry an explicit UTC offset; sqlTime() stays naive
// UTC for the formatted strings returned by getJob and JS comparisons.
const dbTime = (ms = Date.now()): string => new Date(ms).toISOString();
const dbTimeAfter = (seconds: number, from = Date.now()): string => dbTime(from + seconds * 1000);

/** Default lane and priority per plan: a post-process runs before the next credential's sync. */
const DEFAULT_LANE: Record<string, JobLane> = {
  "repair.data": "critical",
  "sync.post_process": "critical",
  "sync.run": "critical",
  "integrity.check": "critical",
  "backup.check": "maintenance",
  "folder.scan": "maintenance",
  "import.finalize": "maintenance",
  "ai.categorize": "maintenance",
  "intelligence.refresh": "maintenance",
  "reclassify.workspace": "maintenance",
  "pip.briefing": "maintenance",
  "maintenance.cleanup": "maintenance",
};

const DEFAULT_PRIORITY: Record<string, number> = {
  "repair.data": 10,
  "sync.post_process": 20,
  "sync.run": 30,
  "integrity.check": 40,
  "backup.check": 10,
  "folder.scan": 30,
  "import.finalize": 30,
  "ai.categorize": 50,
  "intelligence.refresh": 60,
  "reclassify.workspace": 60,
  "pip.briefing": 65,
  "maintenance.cleanup": 70,
};

const DEFAULT_MAX_ATTEMPTS: Record<string, number> = {
  "sync.run": 3,
  "sync.post_process": 5,
  "integrity.check": 3,
  "intelligence.refresh": 3,
};

export interface EnqueueResult {
  id: number;
  created: boolean;
}

function isSqlClient(value: unknown): value is SqlClient {
  return !!value && typeof value === "object" && "query" in value;
}

export async function findIdempotent(
  client: SqlClient,
  workspaceId: number | null,
  type: string,
  key: string,
): Promise<number | null> {
  if (workspaceId == null) {
    const row = await client.get<{ id: number }>(
      "SELECT id::int AS id FROM jobs WHERE workspace_id IS NULL AND type = $1 AND idempotency_key = $2",
      [type, key],
    );
    return row?.id ?? null;
  }
  const row = await client.get<{ id: number }>(
    "SELECT id::int AS id FROM jobs WHERE workspace_id = $1 AND type = $2 AND idempotency_key = $3",
    [workspaceId, type, key],
  );
  return row?.id ?? null;
}

/**
 * Inserts a job, or returns the existing one for the same (workspace, type, idempotency key).
 * `leaseOwner` creates it already leased so the manual SSE route can execute it inline while
 * the worker never claims it.
 */
export function enqueueJob(input: EnqueueJobInput): EnqueueResult | Promise<EnqueueResult>;
export function enqueueJob(client: SqlClient, input: EnqueueJobInput): Promise<EnqueueResult>;
export function enqueueJob(
  clientOrInput: SqlClient | EnqueueJobInput,
  maybeInput?: EnqueueJobInput,
): EnqueueResult | Promise<EnqueueResult> {
  if (!isSqlClient(clientOrInput)) {
    const client = v3Database();
    return client ? enqueueJobPg(client, clientOrInput) : legacy.enqueueJob(clientOrInput);
  }
  return enqueueJobPg(clientOrInput, maybeInput!);
}

async function enqueueJobPg(client: SqlClient, input: EnqueueJobInput): Promise<EnqueueResult> {
  const type = input.type;
  const workspaceId = input.workspaceId ?? null;
  const lane = input.lane ?? DEFAULT_LANE[type] ?? "maintenance";
  const priority = input.priority ?? DEFAULT_PRIORITY[type] ?? 100;
  const maxAttempts =
    input.maxAttempts ?? getJobHandler(type)?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS[type] ?? 5;
  const payloadJson = JSON.stringify(input.payload ?? {});
  const shadow = input.shadow ? 1 : 0;
  const now = Date.now();
  const runAfter = dbTime(now + Math.max(0, input.delayMs ?? 0));
  const key = input.idempotencyKey ?? null;
  const leaseOwner = input.leaseOwner ?? null;
  const status: JobStatus = leaseOwner ? "leased" : "queued";
  const leaseExpires = leaseOwner ? dbTimeAfter(input.leaseSeconds ?? 150, now) : null;
  const heartbeatAt = leaseOwner ? dbTime(now) : null;

  try {
    return await client.transaction(async (tx) => {
      if (key) {
        const existing = await findIdempotent(tx, workspaceId, type, key);
        if (existing != null) return { id: existing, created: false };
      }
      const result = await tx.query<{ id: number }>(
        `INSERT INTO jobs
          (workspace_id, type, lane, idempotency_key, payload_json, status, priority, run_after,
           max_attempts, lease_owner, lease_expires_at, heartbeat_at, shadow)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id`,
        [
          workspaceId,
          type,
          lane,
          key,
          payloadJson,
          status,
          priority,
          runAfter,
          maxAttempts,
          leaseOwner,
          leaseExpires,
          heartbeatAt,
          shadow,
        ],
      );
      return { id: Number(result.rows[0].id), created: true };
    });
  } catch (error) {
    if (key && (error as { code?: unknown }).code === "23505") {
      const existing = await findIdempotent(client, workspaceId, type, key);
      if (existing != null) return { id: existing, created: false };
    }
    throw error;
  }
}

export function getJob(id: number): JobRow | null;
export function getJob(client: SqlClient, id: number): Promise<JobRow | null>;
export function getJob(
  clientOrId: SqlClient | number,
  maybeId?: number,
): JobRow | null | Promise<JobRow | null> {
  if (!isSqlClient(clientOrId)) {
    const client = v3Database();
    return client ? getJobPg(client, clientOrId) : legacy.getJob(clientOrId);
  }
  return getJobPg(clientOrId, maybeId!);
}

async function getJobPg(client: SqlClient, id: number): Promise<JobRow | null> {
  const row = await client.get<JobRow>(
    `SELECT id::int AS id,
       workspace_id,
       type,
       lane,
       idempotency_key,
       payload_version,
       payload_json::text AS payload_json,
       state_json::text AS state_json,
       status,
       priority,
       run_after,
       attempts,
       max_attempts,
       lease_owner,
       to_char(lease_expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS lease_expires_at,
       to_char(heartbeat_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS heartbeat_at,
       shadow,
       last_error_code::text AS last_error_code,
       last_error::text AS last_error,
       to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS created_at,
       to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS updated_at,
       to_char(completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS completed_at
      FROM jobs WHERE id = $1`,
    [id],
  );
  return row ?? null;
}

/** Makes an expired lease claimable again without counting a new attempt; an exhausted job dies. */
export function requeueExpiredLeases(): number | Promise<number>;
export function requeueExpiredLeases(client: SqlClient): Promise<number>;
export function requeueExpiredLeases(maybeClient?: SqlClient): number | Promise<number> {
  if (!isSqlClient(maybeClient)) {
    const client = v3Database();
    return client ? requeueExpiredLeasesPg(client) : legacy.requeueExpiredLeases();
  }
  return requeueExpiredLeasesPg(maybeClient);
}

async function requeueExpiredLeasesPg(client: SqlClient): Promise<number> {
  const now = dbTime();
  const result = await client.query(
    `UPDATE jobs
     SET status = CASE WHEN attempts >= max_attempts THEN 'dead' ELSE 'queued' END,
         lease_owner = NULL,
         lease_expires_at = NULL,
         completed_at = CASE WHEN attempts >= max_attempts THEN NOW() END,
         updated_at = NOW()
   WHERE status = 'leased' AND lease_expires_at IS NOT NULL AND lease_expires_at < $1`,
    [now],
  );
  return result.rowCount ?? 0;
}

export function claimNextJob(lane: JobLane, owner: string, leaseSeconds?: number): JobRow | null;
export function claimNextJob(
  client: SqlClient,
  lane: JobLane,
  owner: string,
  leaseSeconds?: number,
): Promise<JobRow | null>;
export function claimNextJob(
  clientOrLane: SqlClient | JobLane,
  laneOrOwner: JobLane | string,
  ownerOrLease?: string | number,
  maybeLeaseSeconds = 150,
): JobRow | null | Promise<JobRow | null> {
  if (!isSqlClient(clientOrLane)) {
    const client = v3Database();
    const lane = clientOrLane;
    const owner = laneOrOwner as string;
    const lease = typeof ownerOrLease === "number" ? ownerOrLease : 150;
    return client
      ? claimNextJobPg(client, lane, owner, lease)
      : legacy.claimNextJob(lane, owner, lease);
  }
  return claimNextJobPg(
    clientOrLane,
    laneOrOwner as JobLane,
    ownerOrLease as string,
    maybeLeaseSeconds,
  );
}

async function claimNextJobPg(
  client: SqlClient,
  lane: JobLane,
  owner: string,
  leaseSeconds = 150,
): Promise<JobRow | null> {
  return client.transaction(async (tx) => {
    await requeueExpiredLeases(tx);
    const now = dbTime();
    const candidate = await tx.get<JobRow>(
      `SELECT id::int AS id,
             workspace_id,
             type,
             lane,
             idempotency_key,
             payload_version,
             payload_json::text AS payload_json,
             state_json::text AS state_json,
             status,
             priority,
             run_after,
             attempts,
             max_attempts,
             lease_owner,
             to_char(lease_expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS lease_expires_at,
             to_char(heartbeat_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS heartbeat_at,
             shadow,
             last_error_code::text AS last_error_code,
             last_error::text AS last_error,
             to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS updated_at,
             to_char(completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS completed_at
           FROM jobs
          WHERE lane = $1 AND status = 'queued' AND run_after <= $2
          ORDER BY priority ASC, run_after ASC, id ASC
          LIMIT 1`,
      [lane, now],
    );
    if (!candidate) return null;
    const claimed = await tx.query(
      `UPDATE jobs
         SET status = 'leased',
             lease_owner = $1,
             lease_expires_at = $2,
             heartbeat_at = $3,
             attempts = attempts + 1,
             updated_at = NOW()
       WHERE id = $4 AND status = 'queued'`,
      [owner, dbTimeAfter(leaseSeconds), now, candidate.id],
    );
    if ((claimed.rowCount ?? 0) === 0) return null;
    const job = await getJob(tx, candidate.id);
    if (!job) return null;
    await tx.query(
      `INSERT INTO job_attempts (job_id, attempt, started_at, status)
       VALUES ($1, $2, $3, 'running')`,
      [job.id, job.attempts, now],
    );
    return job;
  });
}

/** Claims a specific job (manual inline execution); validates and returns the existing lease. */
export function claimSpecificJob(id: number, owner: string, leaseSeconds?: number): JobRow | null;
export function claimSpecificJob(
  client: SqlClient,
  id: number,
  owner: string,
  leaseSeconds?: number,
): Promise<JobRow | null>;
export function claimSpecificJob(
  clientOrId: SqlClient | number,
  idOrOwner: number | string,
  ownerOrLease?: string | number,
  maybeLeaseSeconds = 300,
): JobRow | null | Promise<JobRow | null> {
  if (!isSqlClient(clientOrId)) {
    const client = v3Database();
    const id = clientOrId;
    const owner = idOrOwner as string;
    const lease = typeof ownerOrLease === "number" ? ownerOrLease : 300;
    return client
      ? claimSpecificJobPg(client, id, owner, lease)
      : legacy.claimSpecificJob(id, owner, lease);
  }
  return claimSpecificJobPg(
    clientOrId,
    idOrOwner as number,
    ownerOrLease as string,
    maybeLeaseSeconds,
  );
}

async function claimSpecificJobPg(
  client: SqlClient,
  id: number,
  owner: string,
  leaseSeconds = 300,
): Promise<JobRow | null> {
  return client.transaction(async (tx) => {
    const job = await getJob(tx, id);
    if (!job) return null;
    const now = sqlTime();
    const dbNow = dbTime();
    if (job.status === "leased" && job.lease_owner === owner) {
      await tx.query(
        `UPDATE jobs
           SET lease_expires_at = $1,
               heartbeat_at = $2,
               updated_at = NOW()
         WHERE id = $3`,
        [dbTimeAfter(leaseSeconds), dbNow, id],
      );
      return await getJob(tx, id);
    }
    const expired = job.lease_expires_at != null && job.lease_expires_at < now;
    if (job.status !== "queued" && !(job.status === "leased" && expired)) return null;
    const result = await tx.query(
      `UPDATE jobs
         SET status = 'leased',
             lease_owner = $1,
             lease_expires_at = $2,
             heartbeat_at = $3,
             attempts = attempts + 1,
             updated_at = NOW()
       WHERE id = $4 AND (status = 'queued' OR (status = 'leased' AND lease_expires_at < $5))`,
      [owner, dbTimeAfter(leaseSeconds), dbNow, id, dbNow],
    );
    if ((result.rowCount ?? 0) === 0) return null;
    const claimed = await getJob(tx, id);
    if (claimed)
      await tx.query(
        `INSERT INTO job_attempts (job_id, attempt, started_at, status)
         VALUES ($1, $2, $3, 'running')`,
        [claimed.id, claimed.attempts, dbNow],
      );
    return claimed;
  });
}

export function heartbeatJob(
  id: number,
  owner: string,
  leaseSeconds?: number,
): boolean | Promise<boolean>;
export function heartbeatJob(
  client: SqlClient,
  id: number,
  owner: string,
  leaseSeconds?: number,
): Promise<boolean>;
export function heartbeatJob(
  clientOrId: SqlClient | number,
  idOrOwner: number | string,
  ownerOrLease?: string | number,
  maybeLeaseSeconds = 150,
): boolean | Promise<boolean> {
  if (!isSqlClient(clientOrId)) {
    const client = v3Database();
    const id = clientOrId;
    const owner = idOrOwner as string;
    const lease = typeof ownerOrLease === "number" ? ownerOrLease : 150;
    return client
      ? heartbeatJobPg(client, id, owner, lease)
      : legacy.heartbeatJob(id, owner, lease);
  }
  return heartbeatJobPg(clientOrId, idOrOwner as number, ownerOrLease as string, maybeLeaseSeconds);
}

async function heartbeatJobPg(
  client: SqlClient,
  id: number,
  owner: string,
  leaseSeconds = 150,
): Promise<boolean> {
  const result = await client.query(
    `UPDATE jobs
       SET lease_expires_at = $1,
           heartbeat_at = $2,
           updated_at = NOW()
     WHERE id = $3 AND status = 'leased' AND lease_owner = $4`,
    [dbTimeAfter(leaseSeconds), dbTime(), id, owner],
  );
  return (result.rowCount ?? 0) > 0;
}

export function saveJobState(id: number, state: Record<string, unknown>): void | Promise<void>;
export function saveJobState(
  client: SqlClient,
  id: number,
  state: Record<string, unknown>,
): Promise<void>;
export function saveJobState(
  clientOrId: SqlClient | number,
  idOrState: number | Record<string, unknown>,
  maybeState?: Record<string, unknown>,
): void | Promise<void> {
  if (!isSqlClient(clientOrId)) {
    const client = v3Database();
    const id = clientOrId;
    const state = idOrState as Record<string, unknown>;
    return client ? saveJobStatePg(client, id, state) : legacy.saveJobState(id, state);
  }
  return saveJobStatePg(clientOrId, idOrState as number, maybeState!);
}

async function saveJobStatePg(
  client: SqlClient,
  id: number,
  state: Record<string, unknown>,
): Promise<void> {
  await client.query(`UPDATE jobs SET state_json = $1, updated_at = NOW() WHERE id = $2`, [
    JSON.stringify(state),
    id,
  ]);
}

export function completeJob(id: number, owner: string): void | Promise<void>;
export function completeJob(client: SqlClient, id: number, owner: string): Promise<void>;
export function completeJob(
  clientOrId: SqlClient | number,
  idOrOwner: number | string,
  maybeOwner?: string,
): void | Promise<void> {
  if (!isSqlClient(clientOrId)) {
    const client = v3Database();
    const id = clientOrId;
    const owner = idOrOwner as string;
    return client ? completeJobPg(client, id, owner) : legacy.completeJob(id, owner);
  }
  return completeJobPg(clientOrId, idOrOwner as number, maybeOwner!);
}

async function completeJobPg(client: SqlClient, id: number, owner: string): Promise<void> {
  await client.transaction(async (tx) => {
    const job = await getJob(tx, id);
    if (!job) return;
    await tx.query(
      `UPDATE jobs
         SET status = 'succeeded',
             completed_at = NOW(),
             lease_owner = NULL,
             lease_expires_at = NULL,
             updated_at = NOW()
       WHERE id = $1 AND status = 'leased' AND lease_owner = $2`,
      [id, owner],
    );
    await tx.query(
      `UPDATE job_attempts
         SET status = 'succeeded',
             finished_at = NOW(),
             duration_ms = CAST(EXTRACT(EPOCH FROM (NOW() - started_at)) * 1000 AS INTEGER)
       WHERE job_id = $1 AND attempt = $2`,
      [id, job.attempts],
    );
  });
}

export interface FailJobInput {
  id: number;
  owner: string;
  errorCode: string;
  error: string;
  retryDelaysMs: number[];
  maxAttempts: number;
}

/** Returns the resulting state: `queued` with a backoff, or `dead` at the attempt cap. */
export function failJob(input: FailJobInput): JobStatus | Promise<JobStatus>;
export function failJob(client: SqlClient, input: FailJobInput): Promise<JobStatus>;
export function failJob(
  clientOrInput: SqlClient | FailJobInput,
  maybeInput?: FailJobInput,
): JobStatus | Promise<JobStatus> {
  if (!isSqlClient(clientOrInput)) {
    const client = v3Database();
    return client ? failJobPg(client, clientOrInput) : legacy.failJob(clientOrInput);
  }
  return failJobPg(clientOrInput, maybeInput!);
}

async function failJobPg(client: SqlClient, input: FailJobInput): Promise<JobStatus> {
  return client.transaction(async (tx) => {
    const job = await getJob(tx, input.id);
    if (!job) return "dead" as JobStatus;
    const dead = job.attempts >= input.maxAttempts;
    const delay = dead
      ? 0
      : (input.retryDelaysMs[job.attempts - 1] ?? input.retryDelaysMs.at(-1) ?? 60_000);
    await tx.query(
      `UPDATE jobs
         SET status = $1,
             run_after = $2,
             lease_owner = NULL,
             lease_expires_at = NULL,
             last_error_code = $3,
             last_error = $4,
             updated_at = NOW(),
             completed_at = CASE WHEN $6 = 'dead' THEN NOW() ELSE NULL END
       WHERE id = $5 AND status = 'leased' AND lease_owner = $7`,
      [
        dead ? "dead" : "queued",
        dbTime(Date.now() + delay),
        input.errorCode,
        input.error.slice(0, 2000),
        input.id,
        dead ? "dead" : "queued",
        input.owner,
      ],
    );
    await tx.query(
      `UPDATE job_attempts
         SET status = 'failed',
             finished_at = NOW(),
             error_code = $1
       WHERE job_id = $2 AND attempt = $3`,
      [input.errorCode, input.id, job.attempts],
    );
    return dead ? ("dead" as JobStatus) : ("queued" as JobStatus);
  });
}

/** Graceful shutdown: a held lease returns to the queue immediately for the next process. */
export function releaseJobLease(id: number, owner: string): void | Promise<void>;
export function releaseJobLease(client: SqlClient, id: number, owner: string): Promise<void>;
export function releaseJobLease(
  clientOrId: SqlClient | number,
  idOrOwner: number | string,
  maybeOwner?: string,
): void | Promise<void> {
  if (!isSqlClient(clientOrId)) {
    const client = v3Database();
    const id = clientOrId;
    const owner = idOrOwner as string;
    return client ? releaseJobLeasePg(client, id, owner) : legacy.releaseJobLease(id, owner);
  }
  return releaseJobLeasePg(clientOrId, idOrOwner as number, maybeOwner!);
}

async function releaseJobLeasePg(client: SqlClient, id: number, owner: string): Promise<void> {
  await client.transaction(async (tx) => {
    const job = await getJob(tx, id);
    if (!job) return;
    await tx.query(
      `UPDATE jobs
         SET status = 'queued',
             lease_owner = NULL,
             lease_expires_at = NULL,
             updated_at = NOW()
       WHERE id = $1 AND status = 'leased' AND lease_owner = $2`,
      [id, owner],
    );
    await tx.query(
      `UPDATE job_attempts
         SET status = 'failed',
             finished_at = NOW(),
             error_code = 'shutdown'
       WHERE job_id = $1 AND attempt = $2`,
      [id, job.attempts],
    );
  });
}

export function retryDeadJob(id: number): boolean | Promise<boolean>;
export function retryDeadJob(client: SqlClient, id: number): Promise<boolean>;
export function retryDeadJob(
  clientOrId: SqlClient | number,
  maybeId?: number,
): boolean | Promise<boolean> {
  if (!isSqlClient(clientOrId)) {
    const client = v3Database();
    return client ? retryDeadJobPg(client, clientOrId) : legacy.retryDeadJob(clientOrId);
  }
  return retryDeadJobPg(clientOrId, maybeId!);
}

async function retryDeadJobPg(client: SqlClient, id: number): Promise<boolean> {
  const result = await client.query(
    `UPDATE jobs
       SET status = 'queued',
           attempts = 0,
           run_after = NOW(),
           lease_owner = NULL,
           lease_expires_at = NULL,
           last_error_code = NULL,
           last_error = NULL,
           completed_at = NULL,
           updated_at = NOW()
     WHERE id = $1 AND status = 'dead'`,
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}

export function cancelJob(id: number): boolean | Promise<boolean>;
export function cancelJob(client: SqlClient, id: number): Promise<boolean>;
export function cancelJob(
  clientOrId: SqlClient | number,
  maybeId?: number,
): boolean | Promise<boolean> {
  if (!isSqlClient(clientOrId)) {
    const client = v3Database();
    return client ? cancelJobPg(client, clientOrId) : legacy.cancelJob(clientOrId);
  }
  return cancelJobPg(clientOrId, maybeId!);
}

async function cancelJobPg(client: SqlClient, id: number): Promise<boolean> {
  const result = await client.query(
    `UPDATE jobs
       SET status = 'cancelled',
           lease_owner = NULL,
           lease_expires_at = NULL,
           completed_at = NOW(),
           updated_at = NOW()
     WHERE id = $1 AND status IN ('queued', 'leased')`,
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}

export function reconcileOrphanAttempts(): number | Promise<number>;
export function reconcileOrphanAttempts(client: SqlClient): Promise<number>;
export function reconcileOrphanAttempts(maybeClient?: SqlClient): number | Promise<number> {
  if (!isSqlClient(maybeClient)) {
    const client = v3Database();
    return client ? reconcileOrphanAttemptsPg(client) : legacy.reconcileOrphanAttempts();
  }
  return reconcileOrphanAttemptsPg(maybeClient);
}

async function reconcileOrphanAttemptsPg(client: SqlClient): Promise<number> {
  const result = await client.query(
    `UPDATE job_attempts
       SET status = 'failed',
           finished_at = NOW(),
           error_code = 'restart'
     WHERE status = 'running'`,
  );
  return result.rowCount ?? 0;
}

export interface QueueStats {
  byStatus: Record<string, number>;
  byLane: Record<string, number>;
  deadLetters: number;
}

export function queueStats(): QueueStats | Promise<QueueStats>;
export function queueStats(client: SqlClient): Promise<QueueStats>;
export function queueStats(maybeClient?: SqlClient): QueueStats | Promise<QueueStats> {
  if (!isSqlClient(maybeClient)) {
    const client = v3Database();
    return client ? queueStatsPg(client) : legacy.queueStats();
  }
  return queueStatsPg(maybeClient);
}

async function queueStatsPg(client: SqlClient): Promise<QueueStats> {
  const rows = await client.all<{ status: string; lane: string; n: number }>(
    `SELECT status, lane, COUNT(*)::int AS n FROM jobs GROUP BY status, lane`,
  );
  const byStatus: Record<string, number> = {};
  const byLane: Record<string, number> = {};
  for (const row of rows) {
    byStatus[row.status] = (byStatus[row.status] ?? 0) + row.n;
    byLane[row.lane] = (byLane[row.lane] ?? 0) + row.n;
  }
  const deadRow = await client.get<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM jobs WHERE status = 'dead'`,
  );
  return { byStatus, byLane, deadLetters: deadRow?.n ?? 0 };
}

export function listDeadLetters(limit?: number): JobRow[] | Promise<JobRow[]>;
export function listDeadLetters(client: SqlClient, limit?: number): Promise<JobRow[]>;
export function listDeadLetters(
  clientOrLimit?: SqlClient | number,
  maybeLimit = 20,
): JobRow[] | Promise<JobRow[]> {
  if (!isSqlClient(clientOrLimit)) {
    const client = v3Database();
    const limit = typeof clientOrLimit === "number" ? clientOrLimit : 20;
    return client ? listDeadLettersPg(client, limit) : legacy.listDeadLetters(limit);
  }
  return listDeadLettersPg(clientOrLimit, maybeLimit);
}

async function listDeadLettersPg(client: SqlClient, limit = 20): Promise<JobRow[]> {
  const rows = await client.all<JobRow>(
    `SELECT id::int AS id,
           workspace_id,
           type,
           lane,
           idempotency_key,
           payload_version,
           payload_json::text AS payload_json,
           state_json::text AS state_json,
           status,
           priority,
           run_after,
           attempts,
           max_attempts,
           lease_owner,
           to_char(lease_expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS lease_expires_at,
           to_char(heartbeat_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS heartbeat_at,
           shadow,
           last_error_code::text AS last_error_code,
           last_error::text AS last_error,
           to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS created_at,
           to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS updated_at,
           to_char(completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS completed_at
      FROM jobs WHERE status = 'dead' ORDER BY updated_at DESC LIMIT $1`,
    [limit],
  );
  return rows;
}
