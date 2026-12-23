import { afterEach, describe, expect, it, vi } from "vitest";

describe("offline queue singleton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("falls back to memory storage when IndexedDB is unavailable", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const singleton = await import("@/lib/offline/singleton");
    const queue = singleton.getOfflineQueue();
    expect(singleton.getOfflineQueue()).toBe(queue);
    expect(singleton.offlineStorageIsMemory()).toBe(true);
  });

  it("uses IndexedDB when present and emits a change event to the window", async () => {
    vi.stubGlobal("indexedDB", { open: vi.fn() });
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", { dispatchEvent });
    const singleton = await import("@/lib/offline/singleton");
    singleton.getOfflineQueue();
    expect(singleton.offlineStorageIsMemory()).toBe(false);
    singleton.emitOfflineQueueChange();
    expect(dispatchEvent).toHaveBeenCalledWith(expect.any(Event));
  });

  it("does not touch a window when there is none", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const singleton = await import("@/lib/offline/singleton");
    expect(() => singleton.emitOfflineQueueChange()).not.toThrow();
  });

  it("falls back to memory and keeps the mutation when IndexedDB refuses to open", async () => {
    vi.stubGlobal("indexedDB", {
      open: () => {
        const request: Record<string, unknown> = {};
        setTimeout(() => {
          (request.onerror as (() => void) | undefined)?.();
        }, 0);
        return request;
      },
    });
    const singleton = await import("@/lib/offline/singleton");
    const queue = singleton.getOfflineQueue();
    const queued = await queue.enqueue(
      {
        url: "/api/v3/transactions",
        method: "POST",
        body: "{}",
        headers: {},
        label: "Add transaction",
      },
      "idem-1",
    );
    expect(queued.id).toBe("idem-1");
    expect(singleton.offlineStorageIsMemory()).toBe(true);
    expect(await queue.list()).toHaveLength(1);
  });

  it("keeps queueing, discarding and clearing in IndexedDB when it opens", async () => {
    vi.stubGlobal("indexedDB", {});
    const client = await import("@penny/offline-client");
    const store = new client.MemoryOfflineStorage();
    vi.doMock("@penny/offline-client", () => ({
      ...client,
      createOfflineIndexedDbStorage: () => store,
    }));
    const singleton = await import("@/lib/offline/singleton");
    const queue = singleton.getOfflineQueue();
    const input = {
      url: "/api/v3/goals",
      method: "POST" as const,
      body: "{}",
      headers: {},
      label: "Goal",
    };
    await queue.enqueue(input, "a");
    await queue.enqueue(input, "b");
    await queue.discard("a");
    expect((await store.all()).map((r) => r.id)).toEqual(["b"]);
    await queue.clear();
    expect(await store.all()).toEqual([]);
    expect(singleton.offlineStorageIsMemory()).toBe(false);
    vi.doUnmock("@penny/offline-client");
  });
});
