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
});
