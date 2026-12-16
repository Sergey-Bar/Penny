import { describe, expect, it, vi } from "vitest";
import { MemoryOfflineStorage, OfflineQueue } from "@penny/offline-client";

function input(overrides: Record<string, unknown> = {}) {
  return {
    url: "/api/v3/transactions/manual",
    method: "POST" as const,
    body: JSON.stringify({ amount: "10.00" }),
    headers: { "content-type": "application/json", "x-workspace-id": "1" },
    label: "transaction",
    ...overrides,
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("OfflineQueue", () => {
  it("sends the stored idempotency key and drops an applied request", async () => {
    const storage = new MemoryOfflineStorage();
    const fetchImpl = vi.fn(async () => json(200, { id: 10 }));
    const queue = new OfflineQueue(storage, { fetchImpl, now: () => 100 });

    await queue.enqueue(input(), "key-1");
    const result = await queue.flush();
    expect(result).toEqual({ applied: 1, failed: 0, remaining: 0 });
    expect(await queue.list()).toEqual([]);
    expect(fetchImpl).toHaveBeenCalledWith("/api/v3/transactions/manual", {
      method: "POST",
      body: JSON.stringify({ amount: "10.00" }),
      headers: {
        "content-type": "application/json",
        "x-workspace-id": "1",
        "idempotency-key": "key-1",
      },
      credentials: "same-origin",
      cache: "no-store",
    });
  });

  it("backs off a network failure and applies on the next due flush", async () => {
    const storage = new MemoryOfflineStorage();
    let clock = 1_000;
    let calls = 0;
    const fetchImpl = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error("offline");
      return json(200, { ok: true });
    });
    const queue = new OfflineQueue(storage, {
      fetchImpl,
      now: () => clock,
      baseDelayMs: 1_500,
      jitter: () => 0,
    });
    await queue.enqueue(input(), "key-1");

    expect(await queue.flush()).toEqual({ applied: 0, failed: 0, remaining: 1 });
    expect((await queue.list())[0]).toMatchObject({
      state: "pending",
      attempts: 1,
      nextAttemptAt: 2_500,
      lastError: "offline",
    });

    clock = 2_500;
    expect(await queue.flush()).toEqual({ applied: 1, failed: 0, remaining: 0 });
  });

  it("retries a 503 and keeps the request", async () => {
    const storage = new MemoryOfflineStorage();
    let clock = 0;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json(503, { code: "unavailable" }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const queue = new OfflineQueue(storage, {
      fetchImpl,
      now: () => clock,
      baseDelayMs: 10,
      jitter: () => 0,
    });
    await queue.enqueue(input(), "key-1");
    await queue.flush();
    clock = 10;
    expect(await queue.flush()).toEqual({ applied: 1, failed: 0, remaining: 0 });
  });

  it("keeps a terminal 400 visible until the user retries or discards it", async () => {
    const storage = new MemoryOfflineStorage();
    const fetchImpl = vi.fn(async () => json(400, { code: "bad_money" }));
    const queue = new OfflineQueue(storage, { fetchImpl, now: () => 100 });
    await queue.enqueue(input(), "key-1");

    expect(await queue.flush()).toEqual({ applied: 0, failed: 1, remaining: 0 });
    expect((await queue.list())[0]).toMatchObject({
      state: "failed",
      lastStatus: 400,
      lastError: "HTTP 400 bad_money",
    });
    await queue.flush();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("stops after the retry budget and exposes a failed row", async () => {
    const storage = new MemoryOfflineStorage();
    let clock = 0;
    const fetchImpl = vi.fn(async () => json(503, { code: "down" }));
    const queue = new OfflineQueue(storage, {
      fetchImpl,
      now: () => clock,
      maxAttempts: 2,
      baseDelayMs: 10,
      jitter: () => 0,
    });
    await queue.enqueue(input(), "key-1");
    await queue.flush();
    clock = 10;
    expect(await queue.flush()).toEqual({ applied: 0, failed: 1, remaining: 0 });
    expect((await queue.list())[0]).toMatchObject({ state: "failed", attempts: 2 });
  });

  it("retries idempotency-in-progress but treats a reused key as terminal", async () => {
    const storage = new MemoryOfflineStorage();
    let clock = 0;
    const inProgress = vi
      .fn()
      .mockResolvedValueOnce(json(409, { code: "idempotency_in_progress" }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const queue = new OfflineQueue(storage, {
      fetchImpl: inProgress,
      now: () => clock,
      baseDelayMs: 10,
      jitter: () => 0,
    });
    await queue.enqueue(input(), "key-1");
    await queue.flush();
    clock = 10;
    expect(await queue.flush()).toEqual({ applied: 1, failed: 0, remaining: 0 });

    const conflict = new OfflineQueue(storage, {
      fetchImpl: vi.fn(async () => json(409, { code: "idempotency_conflict" })),
      now: () => 100,
    });
    await conflict.enqueue(input(), "key-1");
    expect(await conflict.flush()).toEqual({ applied: 0, failed: 1, remaining: 0 });
  });

  it("flushes in enqueue order and reports the visible snapshot", async () => {
    const storage = new MemoryOfflineStorage();
    let clock = 100;
    const urls: string[] = [];
    const queue = new OfflineQueue(storage, {
      fetchImpl: vi.fn(async (url) => {
        urls.push(String(url));
        return json(200, { ok: true });
      }),
      now: () => clock,
      jitter: () => 0,
    });
    await queue.enqueue(input({ url: "/a" }), "a");
    clock += 1;
    await queue.enqueue(input({ url: "/b" }), "b");
    clock += 1;
    await queue.enqueue(input({ url: "/c" }), "c");
    expect(await queue.snapshot()).toMatchObject({
      total: 3,
      pending: 3,
      failed: 0,
      oldestCreatedAt: 100,
    });
    await queue.flush();
    expect(urls).toEqual(["/a", "/b", "/c"]);
    expect((await queue.snapshot()).total).toBe(0);
  });

  it("recovers inflight rows after a reload and supports retry and discard", async () => {
    const storage = new MemoryOfflineStorage();
    const queue = new OfflineQueue(storage, {
      fetchImpl: vi.fn(async () => json(200, { ok: true })),
      now: () => 100,
    });
    const row = await queue.enqueue(input(), "key-1");
    await storage.put({ ...row, state: "inflight" });
    expect(await queue.recover()).toBe(1);
    expect((await queue.list())[0]?.state).toBe("pending");

    await storage.put({ ...row, state: "failed", attempts: 4, lastError: "bad" });
    await queue.retry("key-1");
    expect((await queue.list())[0]).toMatchObject({ state: "pending", attempts: 0 });
    await queue.discard("key-1");
    expect(await queue.list()).toEqual([]);
  });
});
