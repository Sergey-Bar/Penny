import type {
  SyncChangeDto,
  SyncConflictResolution,
  SyncConflictResolutionResult,
} from "@penny/contracts";
import { randomId } from "@/lib/random-id";

export type QueuedMutationState = "pending" | "inflight" | "conflict" | "failed";

/** A mutation that has not been accepted by the server yet. */
export interface QueuedMutation extends SyncChangeDto {
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  state: QueuedMutationState;
  lastError: string | null;
  conflictId?: string;
}

export interface QueueStorage {
  all(): Promise<QueuedMutation[]>;
  put(mutation: QueuedMutation): Promise<void>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
}

/** In-memory storage for tests and for a browser without IndexedDB (session only). */
export class MemoryQueueStorage implements QueueStorage {
  private readonly rows = new Map<string, QueuedMutation>();

  async all(): Promise<QueuedMutation[]> {
    return [...this.rows.values()].map((row) => ({ ...row }));
  }

  async put(mutation: QueuedMutation): Promise<void> {
    this.rows.set(mutation.idempotencyKey, { ...mutation });
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }

  async clear(): Promise<void> {
    this.rows.clear();
  }
}

export type PushOutcome =
  | { status: "applied"; seq?: string }
  | { status: "review"; conflictId: string }
  | { status: "rejected" };

/** The small surface the queue needs from the sync API; `SyncApiClient` implements it. */
export interface SyncTransport {
  push(change: SyncChangeDto): Promise<PushOutcome>;
  resolve(
    conflictId: string,
    resolution: SyncConflictResolution["resolution"],
  ): Promise<SyncConflictResolutionResult>;
}

export class SyncTransportError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly status?: number,
    readonly code?: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "SyncTransportError";
  }
}

export function isRetryableSyncError(error: unknown): boolean {
  if (error instanceof SyncTransportError) return error.retryable;
  return true;
}

export interface QueueSnapshot {
  total: number;
  pending: number;
  inflight: number;
  conflicts: number;
  failed: number;
  oldestCreatedAt: number | null;
  nextRetryAt: number | null;
}

export interface FlushSummary {
  applied: number;
  conflicts: number;
  failed: number;
  remaining: number;
}

export interface MutationQueueOptions {
  now?: () => number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxAttempts?: number;
  jitter?: () => number;
}

function entityKey(change: Pick<SyncChangeDto, "entityType" | "entityId">): string {
  return `${change.entityType}:${change.entityId}`;
}

function toChange(mutation: QueuedMutation): SyncChangeDto {
  return {
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    baseVersion: mutation.baseVersion,
    version: mutation.version,
    op: mutation.op,
    payload: mutation.payload,
    idempotencyKey: mutation.idempotencyKey,
  };
}

/**
 * Durable, ordered queue for sync mutations.
 *
 * - One idempotency key per mutation; enqueueing the same key twice returns the existing row.
 * - Flush is FIFO. A conflict or failure blocks later mutations for the same entity only, so one
 *   broken entity cannot stop a whole workspace.
 * - Retryable failures back off exponentially with jitter and become `failed` after `maxAttempts`.
 * - `recover()` turns an `inflight` row left by a crash back into `pending`.
 * - `resolve()` clears a conflict and fails later queued rows for the same entity, because their
 *   base version is now stale; the UI must retry or discard them explicitly.
 */
export class MutationQueue {
  private readonly now: () => number;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly maxAttempts: number;
  private readonly jitter: () => number;

  constructor(
    private readonly storage: QueueStorage,
    private readonly transport: SyncTransport,
    options: MutationQueueOptions = {},
  ) {
    this.now = options.now ?? Date.now;
    this.baseDelayMs = options.baseDelayMs ?? 1_000;
    this.maxDelayMs = options.maxDelayMs ?? 5 * 60_000;
    this.maxAttempts = options.maxAttempts ?? 8;
    this.jitter = options.jitter ?? Math.random;
  }

  async enqueue(
    input: Omit<SyncChangeDto, "idempotencyKey"> & { idempotencyKey?: string },
  ): Promise<QueuedMutation> {
    const idempotencyKey = input.idempotencyKey ?? randomId();
    const existing = (await this.storage.all()).find(
      (row) => row.idempotencyKey === idempotencyKey,
    );
    if (existing) return existing;
    const now = this.now();
    const mutation: QueuedMutation = {
      ...input,
      idempotencyKey,
      createdAt: now,
      attempts: 0,
      nextAttemptAt: now,
      state: "pending",
      lastError: null,
    };
    await this.storage.put(mutation);
    return mutation;
  }

  async list(): Promise<QueuedMutation[]> {
    return (await this.storage.all()).sort(
      (a, b) => a.createdAt - b.createdAt || a.idempotencyKey.localeCompare(b.idempotencyKey),
    );
  }

  async snapshot(): Promise<QueueSnapshot> {
    const rows = await this.list();
    const count = (state: QueuedMutationState) => rows.filter((row) => row.state === state).length;
    const pending = rows.filter((row) => row.state === "pending");
    return {
      total: rows.length,
      pending: pending.length,
      inflight: count("inflight"),
      conflicts: count("conflict"),
      failed: count("failed"),
      oldestCreatedAt: rows.length > 0 ? Math.min(...rows.map((row) => row.createdAt)) : null,
      nextRetryAt: pending.length > 0 ? Math.min(...pending.map((row) => row.nextAttemptAt)) : null,
    };
  }

  /** Turn rows left in `inflight` by a crash back into work. Returns how many were recovered. */
  async recover(): Promise<number> {
    const rows = await this.storage.all();
    let recovered = 0;
    for (const row of rows) {
      if (row.state !== "inflight") continue;
      await this.storage.put({ ...row, state: "pending", nextAttemptAt: this.now() });
      recovered += 1;
    }
    return recovered;
  }

  async flush(): Promise<FlushSummary> {
    const rows = await this.list();
    const blocked = new Set<string>();
    const summary: FlushSummary = { applied: 0, conflicts: 0, failed: 0, remaining: 0 };

    for (const row of rows) {
      if (row.state !== "pending" || row.nextAttemptAt > this.now()) continue;
      const key = entityKey(row);
      if (blocked.has(key)) continue;

      await this.storage.put({ ...row, state: "inflight" });
      try {
        const outcome = await this.transport.push(toChange(row));
        if (outcome.status === "applied") {
          await this.storage.delete(row.idempotencyKey);
          summary.applied += 1;
          continue;
        }
        if (outcome.status === "review") {
          await this.storage.put({
            ...row,
            state: "conflict",
            conflictId: outcome.conflictId,
            lastError: "review",
          });
          blocked.add(key);
          summary.conflicts += 1;
          continue;
        }
        await this.storage.put({ ...row, state: "failed", lastError: "rejected" });
        blocked.add(key);
        summary.failed += 1;
      } catch (error) {
        const attempts = row.attempts + 1;
        const message = error instanceof Error ? error.message : String(error);
        const retryable = isRetryableSyncError(error) && attempts < this.maxAttempts;
        if (retryable) {
          await this.storage.put({
            ...row,
            state: "pending",
            attempts,
            nextAttemptAt: this.now() + this.backoff(attempts),
            lastError: message,
          });
        } else {
          await this.storage.put({ ...row, state: "failed", attempts, lastError: message });
          summary.failed += 1;
        }
        blocked.add(key);
      }
    }

    summary.remaining = (await this.snapshot()).pending;
    return summary;
  }

  async retry(idempotencyKey: string): Promise<void> {
    const row = (await this.storage.all()).find((item) => item.idempotencyKey === idempotencyKey);
    if (!row) return;
    await this.storage.put({
      ...row,
      state: "pending",
      attempts: 0,
      nextAttemptAt: this.now(),
      lastError: null,
      conflictId: undefined,
    });
  }

  async discard(idempotencyKey: string): Promise<void> {
    await this.storage.delete(idempotencyKey);
  }

  async clear(): Promise<void> {
    await this.storage.clear();
  }

  async resolve(
    conflictId: string,
    resolution: SyncConflictResolution["resolution"],
  ): Promise<SyncConflictResolutionResult> {
    const rows = await this.storage.all();
    const conflict = rows.find((row) => row.conflictId === conflictId);
    const result = await this.transport.resolve(conflictId, resolution);
    if (!conflict) return result;
    await this.storage.delete(conflict.idempotencyKey);

    for (const row of rows) {
      if (row.idempotencyKey === conflict.idempotencyKey) continue;
      if (entityKey(row) !== entityKey(conflict)) continue;
      if (row.state !== "pending") continue;
      if (
        resolution === "accept_local" &&
        result.version !== undefined &&
        row.baseVersion >= result.version
      ) {
        continue;
      }
      await this.storage.put({
        ...row,
        state: "failed",
        lastError: "conflict_resolved",
      });
    }
    return result;
  }

  private backoff(attempt: number): number {
    const raw = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** Math.max(0, attempt - 1));
    return Math.round(raw + this.jitter() * raw * 0.2);
  }
}
