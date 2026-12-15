import type { QueueStorage, QueuedMutation } from "./queue";

const STORE = "mutations";
const DEFAULT_DB = "penny-sync";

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
    return Promise.reject(
      new Error("IndexedDB is not available; use MemoryQueueStorage for this runtime"),
    );
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "idempotencyKey" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the sync database"));
  });
}

/**
 * Browser storage for `MutationQueue`. The queue survives reloads and crashes; `recover()` turns
 * any row left `inflight` back into work. A private-mode browser that blocks IndexedDB should fall
 * back to `MemoryQueueStorage` (session only) rather than dropping the mutation.
 */
export function createIndexedDbStorage(name = DEFAULT_DB): QueueStorage {
  let database: Promise<IDBDatabase> | null = null;
  const db = () => (database ??= open(name));

  return {
    async all(): Promise<QueuedMutation[]> {
      const handle = await db();
      const tx = handle.transaction(STORE, "readonly");
      // Attach the transaction handler before awaiting the request: oncomplete can fire in the
      // same tick as a fast request, and a later listener would wait forever.
      const finished = done(tx);
      const rows = await request(tx.objectStore(STORE).getAll() as IDBRequest<QueuedMutation[]>);
      await finished;
      return rows;
    },
    async put(mutation: QueuedMutation): Promise<void> {
      const handle = await db();
      const tx = handle.transaction(STORE, "readwrite");
      const finished = done(tx);
      tx.objectStore(STORE).put(mutation);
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
