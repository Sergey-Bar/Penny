import { randomId } from "@/lib/random-id";

export type OfflineMethod = "POST" | "PATCH" | "PUT" | "DELETE";
type OfflineRequestState = "pending" | "inflight" | "failed";

interface OfflineRequestInput {
  url: string;
  method: OfflineMethod;
  body: string | null;
  headers: Record<string, string>;
  label: string;
}

export interface QueuedRequest extends OfflineRequestInput {
  /** The idempotency key is the queue id, so a replay always hits the same server row. */
  id: string;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  state: OfflineRequestState;
  lastError: string | null;
  lastStatus: number | null;
}

export interface OfflineQueueStorage {
  all(): Promise<QueuedRequest[]>;
  put(request: QueuedRequest): Promise<void>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryOfflineStorage implements OfflineQueueStorage {
  private readonly rows = new Map<string, QueuedRequest>();

  async all(): Promise<QueuedRequest[]> {
    return [...this.rows.values()].map((row) => ({ ...row }));
  }

  async put(request: QueuedRequest): Promise<void> {
    this.rows.set(request.id, { ...request });
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }

  async clear(): Promise<void> {
    this.rows.clear();
  }
}

export interface OfflineQueueSnapshot {
  total: number;
  pending: number;
  inflight: number;
  failed: number;
  oldestCreatedAt: number | null;
  nextRetryAt: number | null;
}

interface OfflineFlushResult {
  applied: number;
  failed: number;
  remaining: number;
}

interface OfflineQueueOptions {
  fetchImpl?: typeof fetch;
  now?: () => number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxAttempts?: number;
  jitter?: () => number;
}

const RETRYABLE_STATUS = new Set([408, 425, 429]);

function retryableStatus(status: number): boolean {
  return RETRYABLE_STATUS.has(status) || status >= 500;
}

/**
 * Durable queue for first-party JSON mutations.
 *
 * The server already deduplicates on `Idempotency-Key`; this queue stores that key with the request,
 * replays in FIFO order, backs off retryable failures and keeps terminal failures visible so the
 * user can retry or discard them. It is not the money-merge queue: sync conflicts stay server-side
 * and are resolved by the owner in `/v3/sync`.
 */
export class OfflineQueue {
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly maxAttempts: number;
  private readonly jitter: () => number;

  constructor(
    private readonly storage: OfflineQueueStorage,
    options: OfflineQueueOptions = {},
  ) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
    this.baseDelayMs = options.baseDelayMs ?? 1_500;
    this.maxDelayMs = options.maxDelayMs ?? 5 * 60_000;
    this.maxAttempts = options.maxAttempts ?? 8;
    this.jitter = options.jitter ?? Math.random;
  }

  async enqueue(input: OfflineRequestInput, idempotencyKey = randomId()): Promise<QueuedRequest> {
    const existing = (await this.storage.all()).find((row) => row.id === idempotencyKey);
    if (existing) return existing;
    const now = this.now();
    const request: QueuedRequest = {
      ...input,
      id: idempotencyKey,
      createdAt: now,
      attempts: 0,
      nextAttemptAt: now,
      state: "pending",
      lastError: null,
      lastStatus: null,
    };
    await this.storage.put(request);
    return request;
  }

  async list(): Promise<QueuedRequest[]> {
    return (await this.storage.all()).sort(
      (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id),
    );
  }

  async snapshot(): Promise<OfflineQueueSnapshot> {
    const rows = await this.list();
    const count = (state: OfflineRequestState) => rows.filter((row) => row.state === state).length;
    const pending = rows.filter((row) => row.state === "pending");
    return {
      total: rows.length,
      pending: pending.length,
      inflight: count("inflight"),
      failed: count("failed"),
      oldestCreatedAt: rows.length > 0 ? Math.min(...rows.map((row) => row.createdAt)) : null,
      nextRetryAt: pending.length > 0 ? Math.min(...pending.map((row) => row.nextAttemptAt)) : null,
    };
  }

  /** Reset requests left `inflight` by a reload or crash. */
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

  async flush(): Promise<OfflineFlushResult> {
    const rows = await this.list();
    const result: OfflineFlushResult = { applied: 0, failed: 0, remaining: 0 };

    for (const row of rows) {
      if (row.state !== "pending" || row.nextAttemptAt > this.now()) continue;
      await this.storage.put({ ...row, state: "inflight" });

      let response: Response;
      try {
        response = await this.fetchImpl(row.url, {
          method: row.method,
          body: row.body ?? undefined,
          headers: { ...row.headers, "idempotency-key": row.id },
          credentials: "same-origin",
          cache: "no-store",
        });
      } catch (error) {
        if (await this.retryOrFail(row, error instanceof Error ? error.message : "network")) {
          result.failed += 1;
        }
        continue;
      }

      if (response.ok) {
        await this.storage.delete(row.id);
        result.applied += 1;
        continue;
      }

      let code = "";
      try {
        const body = (await response.json()) as { code?: unknown };
        code = typeof body.code === "string" ? body.code : "";
      } catch {
        // Non-JSON failures use the status text.
      }

      if (response.status === 409 && code === "idempotency_in_progress") {
        if (await this.retryOrFail(row, "The previous attempt is still running")) {
          result.failed += 1;
        }
        continue;
      }
      if (retryableStatus(response.status)) {
        if (await this.retryOrFail(row, `HTTP ${response.status}${code ? ` ${code}` : ""}`)) {
          result.failed += 1;
        }
        continue;
      }

      await this.storage.put({
        ...row,
        state: "failed",
        attempts: row.attempts + 1,
        lastStatus: response.status,
        lastError: `HTTP ${response.status}${code ? ` ${code}` : ""}`,
      });
      result.failed += 1;
    }

    result.remaining = (await this.snapshot()).pending;
    return result;
  }

  async retry(id: string): Promise<void> {
    const row = (await this.storage.all()).find((item) => item.id === id);
    if (!row) return;
    await this.storage.put({
      ...row,
      state: "pending",
      attempts: 0,
      nextAttemptAt: this.now(),
      lastError: null,
      lastStatus: null,
    });
  }

  async discard(id: string): Promise<void> {
    await this.storage.delete(id);
  }

  async clear(): Promise<void> {
    await this.storage.clear();
  }

  private async retryOrFail(row: QueuedRequest, message: string): Promise<boolean> {
    const attempts = row.attempts + 1;
    if (attempts >= this.maxAttempts) {
      await this.storage.put({
        ...row,
        state: "failed",
        attempts,
        lastError: message,
      });
      return true;
    }
    await this.storage.put({
      ...row,
      state: "pending",
      attempts,
      nextAttemptAt: this.now() + this.backoff(attempts),
      lastError: message,
    });
    return false;
  }

  private backoff(attempt: number): number {
    const raw = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** Math.max(0, attempt - 1));
    return Math.round(raw + this.jitter() * raw * 0.2);
  }
}
