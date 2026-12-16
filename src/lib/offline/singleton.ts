import { createOfflineIndexedDbStorage } from "./indexeddb";
import { MemoryOfflineStorage, OfflineQueue } from "./queue";

export const OFFLINE_QUEUE_EVENT = "penny:offline-queue-change";

let instance: OfflineQueue | null = null;
let mode: "indexeddb" | "memory" = "indexeddb";

/**
 * The browser queue. IndexedDB survives reloads; a browser that blocks it falls back to memory for
 * the session rather than dropping the mutation. The fallback is visible in the queue panel copy.
 */
export function getOfflineQueue(): OfflineQueue {
  if (!instance) {
    if (typeof indexedDB === "undefined") {
      mode = "memory";
      instance = new OfflineQueue(new MemoryOfflineStorage());
    } else {
      instance = new OfflineQueue(createOfflineIndexedDbStorage());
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
