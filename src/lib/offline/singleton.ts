import {
  createOfflineIndexedDbStorage,
  MemoryOfflineStorage,
  OfflineQueue,
} from "@penny/offline-client";

export const OFFLINE_QUEUE_EVENT = "penny:offline-queue-change";

let instance: OfflineQueue | null = null;
let mode: "indexeddb" | "memory" = "indexeddb";

// The first read decides once: falling back later would hide the requests IndexedDB already holds.
function createStorage(): ReturnType<typeof createOfflineIndexedDbStorage> {
  const idb = createOfflineIndexedDbStorage();
  const chosen = idb.all().then(
    () => idb,
    () => {
      mode = "memory";
      return new MemoryOfflineStorage();
    },
  );
  return {
    all: async () => (await chosen).all(),
    put: async (request) => (await chosen).put(request),
    delete: async (id) => (await chosen).delete(id),
    clear: async () => (await chosen).clear(),
  };
}

/**
 * The browser queue. IndexedDB survives reloads; a browser that blocks it (or fails to open it, as
 * private mode often does) falls back to memory for the session rather than dropping the mutation.
 * The fallback is visible in the queue panel copy.
 */
export function getOfflineQueue(): OfflineQueue {
  if (!instance) {
    if (typeof indexedDB === "undefined") {
      mode = "memory";
      instance = new OfflineQueue(new MemoryOfflineStorage());
    } else {
      instance = new OfflineQueue(createStorage());
    }
  }
  return instance;
}

export function offlineStorageIsMemory(): boolean {
  getOfflineQueue();
  return mode === "memory";
}

export function emitOfflineQueueChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OFFLINE_QUEUE_EVENT));
}
