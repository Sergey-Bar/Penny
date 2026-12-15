import { describe, expect, it, vi } from "vitest";
import {
  MemoryQueueStorage,
  MutationQueue,
  SyncTransportError,
  isRetryableSyncError,
  type FlushSummary,
  type MutationQueueOptions,
  type PushOutcome,
  type QueueSnapshot,
  type QueuedMutation,
  type QueuedMutationState,
  type QueueStorage,
  type SyncTransport,
} from "@/lib/sync";

function baseChange(overrides: Partial<QueuedMutation> = {}) {
  return {
    entityType: "transactions",
    entityId: "1",
    baseVersion: 0,
    version: 1,
    op: "upsert" as const,
    payload: { amount: "10.00" },
    ...overrides,
  };
}

function fakeTransport(overrides: Partial<SyncTransport> = {}): SyncTransport {
  return {
    push: vi.fn(async () => ({ status: "applied" as const, seq: "1" })),
    resolve: vi.fn(async (conflictId: string) => ({
      conflictId,
      status: "resolved" as const,
      version: 2,
      seq: "9",
    })),
    ...overrides,
  };
}

describe("MutationQueue", () => {
  it("assigns an idempotency key and returns the existing row for a replay", async () => {
    const storage = new MemoryQueueStorage();
    const queue = new MutationQueue(storage, fakeTransport());
    const first = await queue.enqueue({ ...baseChange(), idempotencyKey: "same-key" });
    const second = await queue.enqueue({ ...baseChange(), idempotencyKey: "same-key" });
    expect(second).toEqual(first);
    expect((await queue.snapshot()).pending).toBe(1);

    const generated = await queue.enqueue(baseChange());
    expect(generated.idempotencyKey).toMatch(/[0-9a-f-]{36}/);
  });

  it("flushes in enqueue order and removes applied rows", async () => {
    const storage = new MemoryQueueStorage();
    const pushed: string[] = [];
    let clock = 100;
    const queue = new MutationQueue(
      storage,
      fakeTransport({
        push: vi.fn(async (change) => {
          pushed.push(change.entityId);
          return { status: "applied" as const, seq: "1" };
        }),
      }),
      { now: () => clock },
    );
    await queue.enqueue(baseChange({ entityId: "a" }));
    clock += 1;
    await queue.enqueue(baseChange({ entityId: "b" }));
    clock += 1;
    await queue.enqueue(baseChange({ entityId: "c" }));

    const summary: FlushSummary = await queue.flush();
    expect(summary).toEqual({ applied: 3, conflicts: 0, failed: 0, remaining: 0 });
    expect(pushed).toEqual(["a", "b", "c"]);
    expect(await queue.list()).toEqual([]);
  });

  it("blocks the rest of one entity on review but still flushes another entity", async () => {
    const storage = new MemoryQueueStorage();
    const queue = new MutationQueue(
      storage,
      fakeTransport({
        push: vi.fn(async (change) => {
          if (change.idempotencyKey === "txn-1-a") {
            return {
              status: "review" as const,
              conflictId: "11111111-1111-4111-8111-111111111111",
            };
          }
          return { status: "applied" as const, seq: "2" };
        }),
      }),
      { now: () => 100 },
    );
    await queue.enqueue(baseChange({ entityId: "1", idempotencyKey: "txn-1-a" }));
    await queue.enqueue(baseChange({ entityId: "1", idempotencyKey: "txn-1-b" }));
    await queue.enqueue(baseChange({ entityId: "2", idempotencyKey: "txn-2-a" }));

    const summary = await queue.flush();
    expect(summary).toEqual({ applied: 1, conflicts: 1, failed: 0, remaining: 1 });
    const rows = await queue.list();
    expect(rows.map((row) => [row.idempotencyKey, row.state])).toEqual([
      ["txn-1-a", "conflict"],
      ["txn-1-b", "pending"],
    ]);
  });

  it("backs off a retryable failure and applies on the next due flush", async () => {
    const storage = new MemoryQueueStorage();
    let clock = 1_000;
    let calls = 0;
    const push = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new SyncTransportError("offline", true);
      return { status: "applied" as const, seq: "3" };
    });
    const queue = new MutationQueue(storage, fakeTransport({ push }), {
      now: () => clock,
      baseDelayMs: 1_000,
      jitter: () => 0,
    });
    await queue.enqueue(baseChange());

    const first = await queue.flush();
    expect(first).toEqual({ applied: 0, conflicts: 0, failed: 0, remaining: 1 });
    const waiting = await queue.list();
    expect(waiting[0]).toMatchObject({ state: "pending", attempts: 1, nextAttemptAt: 2_000 });
    expect(waiting[0]?.lastError).toContain("offline");

    clock = 2_000;
    const second = await queue.flush();
    expect(second).toEqual({ applied: 1, conflicts: 0, failed: 0, remaining: 0 });
    expect(push).toHaveBeenCalledTimes(2);
  });

  it("moves a mutation to failed after the retry budget and does not retry it automatically", async () => {
    const storage = new MemoryQueueStorage();
    let clock = 0;
    const queue = new MutationQueue(
      storage,
      fakeTransport({
        push: vi.fn(async () => {
          throw new SyncTransportError("still down", true);
        }),
      }),
      { now: () => clock, maxAttempts: 2, baseDelayMs: 10, jitter: () => 0 },
    );
    await queue.enqueue(baseChange());
    await queue.flush();
    clock = 100;
    const second = await queue.flush();
    expect(second.failed).toBe(1);
    expect((await queue.list())[0]).toMatchObject({ state: "failed", attempts: 2 });

    clock = 1_000;
    const third = await queue.flush();
    expect(third).toEqual({ applied: 0, conflicts: 0, failed: 0, remaining: 0 });
  });

  it("fails a non-retryable transport error immediately", async () => {
    const storage = new MemoryQueueStorage();
    const queue = new MutationQueue(
      storage,
      fakeTransport({
        push: vi.fn(async () => {
          throw new SyncTransportError("token revoked", false, 401, "unauthorized");
        }),
      }),
    );
    await queue.enqueue(baseChange());
    const summary = await queue.flush();
    expect(summary.failed).toBe(1);
    expect((await queue.list())[0]).toMatchObject({
      state: "failed",
      attempts: 1,
      lastError: "token revoked",
    });
  });

  it("recovers inflight rows left by a crash", async () => {
    const storage = new MemoryQueueStorage();
    const queue = new MutationQueue(storage, fakeTransport());
    const row = await queue.enqueue(baseChange());
    await storage.put({ ...row, state: "inflight" });
    expect(await queue.recover()).toBe(1);
    expect((await queue.list())[0]?.state).toBe("pending");
  });

  it("clears a resolved conflict and fails later rows with a stale base version", async () => {
    const storage: QueueStorage = new MemoryQueueStorage();
    let clock = 1;
    const queue = new MutationQueue(storage, fakeTransport(), { now: () => clock });
    const conflict = await queue.enqueue(baseChange({ idempotencyKey: "old" }));
    await storage.put({
      ...conflict,
      state: "conflict",
      conflictId: "22222222-2222-4222-8222-222222222222",
    });
    clock += 1;
    await queue.enqueue(baseChange({ idempotencyKey: "stale", baseVersion: 1, version: 2 }));
    clock += 1;
    await queue.enqueue(baseChange({ idempotencyKey: "fresh", baseVersion: 2, version: 3 }));

    const result = await queue.resolve("22222222-2222-4222-8222-222222222222", "accept_local");
    expect(result.status).toBe("resolved");
    const rows = await queue.list();
    expect(rows.map((row) => [row.idempotencyKey, row.state])).toEqual([
      ["stale", "failed"],
      ["fresh", "pending"],
    ]);
    expect(rows[0]?.lastError).toBe("conflict_resolved");
  });

  it("exposes the public option and snapshot types and classifies retryable errors", async () => {
    const options: MutationQueueOptions = { maxAttempts: 3 };
    const outcome: PushOutcome = { status: "applied", seq: "1" };
    const state: QueuedMutationState = "pending";
    const queue = new MutationQueue(new MemoryQueueStorage(), fakeTransport(), options);
    const snapshot: QueueSnapshot = await queue.snapshot();
    expect(snapshot).toMatchObject({ total: 0, pending: 0, conflicts: 0, failed: 0 });
    expect(outcome.status).toBe("applied");
    expect(state).toBe("pending");
    expect(isRetryableSyncError(new Error("network"))).toBe(true);
    expect(isRetryableSyncError(new SyncTransportError("bad request", false))).toBe(false);
  });

  it("retries a failed row and discards it on request", async () => {
    const storage = new MemoryQueueStorage();
    const queue = new MutationQueue(storage, fakeTransport());
    const row = await queue.enqueue(baseChange());
    await storage.put({ ...row, state: "failed", attempts: 4, lastError: "bad" });
    await queue.retry(row.idempotencyKey);
    expect((await queue.list())[0]).toMatchObject({ state: "pending", attempts: 0 });
    await queue.discard(row.idempotencyKey);
    expect(await queue.list()).toEqual([]);
  });
});
