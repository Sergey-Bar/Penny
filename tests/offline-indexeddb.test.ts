import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createOfflineIndexedDbStorage } from "@/lib/offline/indexeddb";
import type { QueuedRequest } from "@/lib/offline/queue";

type Handler = (() => void) | null;

class FakeRequest<T> {
  onsuccess: Handler = null;
  onerror: Handler = null;
  onupgradeneeded: Handler = null;
  result!: T;
  error: Error | null = null;
}

class FakeStore {
  constructor(
    private readonly rows: Map<string, QueuedRequest>,
    private readonly tx: FakeTransaction,
  ) {}

  getAll() {
    const request = new FakeRequest<QueuedRequest[]>();
    setTimeout(() => {
      request.result = [...this.rows.values()];
      request.onsuccess?.();
      this.tx.finish();
    }, 0);
    return request;
  }

  put(entry: QueuedRequest) {
    this.rows.set(entry.id, entry);
    setTimeout(() => this.tx.finish(), 0);
  }

  delete(id: string) {
    this.rows.delete(id);
    setTimeout(() => this.tx.finish(), 0);
  }

  clear() {
    this.rows.clear();
    setTimeout(() => this.tx.finish(), 0);
  }
}

class FakeTransaction {
  oncomplete: Handler = null;
  onerror: Handler = null;
  onabort: Handler = null;
  readonly store: FakeStore;

  constructor(rows: Map<string, QueuedRequest>) {
    this.store = new FakeStore(rows, this);
  }

  objectStore() {
    return this.store;
  }

  finish() {
    this.oncomplete?.();
  }
}

class FakeDatabase {
  readonly rows = new Map<string, QueuedRequest>();
  created = false;

  objectStoreNames = {
    contains: () => this.created,
  };

  createObjectStore() {
    this.created = true;
  }

  transaction() {
    return new FakeTransaction(this.rows);
  }
}

function installIndexedDb(): FakeDatabase {
  const database = new FakeDatabase();
  const factory = {
    open: () => {
      const request = new FakeRequest<FakeDatabase>();
      setTimeout(() => {
        request.result = database;
        request.onupgradeneeded?.();
        request.onsuccess?.();
      }, 0);
      return request;
    },
  };
  globalThis.indexedDB = factory as unknown as IDBFactory;
  return database;
}

function request(overrides: Partial<QueuedRequest> = {}): QueuedRequest {
  return {
    id: "key-1",
    url: "/api/v3/transactions/manual",
    method: "POST",
    body: "{}",
    headers: { "content-type": "application/json" },
    label: "transaction",
    createdAt: 1,
    attempts: 0,
    nextAttemptAt: 1,
    state: "pending",
    lastError: null,
    lastStatus: null,
    ...overrides,
  };
}

describe("Offline IndexedDB storage", () => {
  const original = globalThis.indexedDB;

  beforeEach(() => {
    installIndexedDb();
  });

  afterEach(() => {
    if (original) globalThis.indexedDB = original;
    else delete (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  });

  it("stores, lists, deletes and clears queued requests", async () => {
    const storage = createOfflineIndexedDbStorage("penny-offline-test");
    const entry = request();
    await storage.put(entry);
    expect(await storage.all()).toEqual([entry]);

    await storage.delete(entry.id);
    expect(await storage.all()).toEqual([]);

    await storage.put(entry);
    await storage.clear();
    expect(await storage.all()).toEqual([]);
  });

  it("creates the object store on first open", async () => {
    const database = installIndexedDb();
    database.created = false;
    const storage = createOfflineIndexedDbStorage("penny-offline-test");
    await storage.put(request());
    expect(database.created).toBe(true);
  });

  it("fails clearly when the runtime has no IndexedDB", async () => {
    // @ts-expect-error -- simulate a browser or private mode without IndexedDB
    delete globalThis.indexedDB;
    const storage = createOfflineIndexedDbStorage("penny-offline-test");
    await expect(storage.all()).rejects.toThrow("IndexedDB is not available");
  });
});
