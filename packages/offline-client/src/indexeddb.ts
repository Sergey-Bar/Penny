import type { OfflineQueueStorage, QueuedRequest } from "./queue";

const STORE = "requests";
const DEFAULT_DB = "penny-offline";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function open(name: string): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available"));
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the offline queue"));
  });
}

/** Browser persistence for queued mutations; the queue survives reloads and crashes. */
export function createOfflineIndexedDbStorage(name = DEFAULT_DB): OfflineQueueStorage {
  let database: Promise<IDBDatabase> | null = null;
  const db = () => (database ??= open(name));

  return {
    async all(): Promise<QueuedRequest[]> {
      const handle = await db();
      const tx = handle.transaction(STORE, "readonly");
      const finished = done(tx);
      const rows = await request(tx.objectStore(STORE).getAll() as IDBRequest<QueuedRequest[]>);
      await finished;
      return rows;
    },
    async put(entry: QueuedRequest): Promise<void> {
      const handle = await db();
      const tx = handle.transaction(STORE, "readwrite");
      const finished = done(tx);
      tx.objectStore(STORE).put(entry);
      await finished;
    },
    async delete(id: string): Promise<void> {
      const handle = await db();
      const tx = handle.transaction(STORE, "readwrite");
      const finished = done(tx);
      tx.objectStore(STORE).delete(id);
      await finished;
    },
    async clear(): Promise<void> {
      const handle = await db();
      const tx = handle.transaction(STORE, "readwrite");
      const finished = done(tx);
      tx.objectStore(STORE).clear();
      await finished;
    },
  };
}
