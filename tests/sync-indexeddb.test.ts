import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createIndexedDbStorage } from "@/lib/sync/indexeddb";
import type { QueuedMutation } from "@/lib/sync/queue";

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
    private readonly rows: Map<string, QueuedMutation>,
    private readonly tx: FakeTransaction,
  ) {}

  getAll() {
    const request = new FakeRequest<QueuedMutation[]>();
    setTimeout(() => {
      request.result = [...this.rows.values()];
      request.onsuccess?.();
      this.tx.finish();
    }, 0);
    return request;
  }

  put(mutation: QueuedMutation) {
    this.rows.set(mutation.idempotencyKey, mutation);
    setTimeout(() => this.tx.finish(), 0);
  }

  delete(key: string) {
    this.rows.delete(key);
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

  constructor(rows: Map<string, QueuedMutation>) {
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
  readonly rows = new Map<string, QueuedMutation>();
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

function installIndexedDb(options: { failContains?: boolean } = {}): FakeDatabase {
  const database = new FakeDatabase();
  if (options.failContains) database.created = true;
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

function row(overrides: Partial<QueuedMutation> = {}): QueuedMutation {
  return {
    entityType: "transactions",
    entityId: "1",
    baseVersion: 0,
    version: 1,
    op: "upsert",
    payload: { amount: "10.00" },
    idempotencyKey: "key-1",
    createdAt: 1,
    attempts: 0,
    nextAttemptAt: 1,
    state: "pending",
    lastError: null,
    ...overrides,
  };
}

describe("IndexedDB queue storage", () => {
  const original = globalThis.indexedDB;

  beforeEach(() => {
    installIndexedDb();
  });

  afterEach(() => {
    if (original) globalThis.indexedDB = original;
    else delete (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  });

  it("stores, lists, deletes and clears queued mutations", async () => {
    const storage = createIndexedDbStorage("penny-sync-test");
    const mutation = row();
    await storage.put(mutation);
    expect(await storage.all()).toEqual([mutation]);

    await storage.delete(mutation.idempotencyKey);
    expect(await storage.all()).toEqual([]);

    await storage.put(mutation);
    await storage.clear();
    expect(await storage.all()).toEqual([]);
  });

  it("creates the object store on first open", async () => {
    const database = installIndexedDb({ failContains: true });
    database.created = false;
    const storage = createIndexedDbStorage("penny-sync-test");
    await storage.put(row());
    expect(database.created).toBe(true);
  });

  it("fails clearly when the runtime has no IndexedDB", async () => {
    // @ts-expect-error -- simulate a browser or private mode without IndexedDB
    delete globalThis.indexedDB;
    const storage = createIndexedDbStorage("penny-sync-test");
    await expect(storage.all()).rejects.toThrow("IndexedDB is not available");
  });
});
