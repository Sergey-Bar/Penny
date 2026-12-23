import {
  createOfflineIndexedDbStorage,
  MemoryOfflineStorage,
  OfflineQueue,
  type QueuedRequest,
} from "@penny/offline-client";

export const OFFLINE_QUEUE_EVENT = "penny:offline-queue-change";

let instance: OfflineQueue | null = null;
let mode: "indexeddb" | "memory" = "indexeddb";

function createStorage() {
  const memory = new MemoryOfflineStorage();
  const idb = createOfflineIndexedDbStorage();
  let useMemory = false;
  const degrade = () => {
    mode = "memory";
    useMemory = true;
  };
  return {
    async all() {
      if (useMemory) return memory.all();
      try {
        return await idb.all();
      } catch {
        degrade();
        return memory.all();
      }
    },
    async put(request: QueuedRequest) {
      if (useMemory) return memory.put(request);
      try {
        return await idb.put(request);
      } catch {
        degrade();
        return memory.put(request);
      }
    },
    async delete(id: string) {
      if (useMemory) return memory.delete(id);
      try {
        return await idb.delete(id);
      } catch {
        degrade();
        return memory.delete(id);
      }
    },
    async clear() {
      if (useMemory) return memory.clear();
      try {
        return await idb.clear();
      } catch {
        degrade();
        return memory.clear();
      }
    },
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
