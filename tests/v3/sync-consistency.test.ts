import crypto from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authorizeDevice,
  conflictReason,
  createDeviceSession,
  createPgClient,
  decideSyncConflict,
  listWorkspaceConflicts,
  pullChanges,
  pushChanges,
  resolveWorkspaceConflict,
  runPostgresMigrations,
  setPreference,
  startSyncApi,
  withWorkspace,
  type DevicePrincipal,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let dbUrl = "";
let client: SqlClient;

async function device(name: string): Promise<{ principal: DevicePrincipal; token: string }> {
  const deviceId = crypto.randomUUID();
  const session = await withWorkspace(client, 1, (tx) =>
    createDeviceSession(tx, {
      workspaceId: 1,
      deviceId,
      name,
      platform: "ios",
      publicKey: Buffer.from(`${name}-key`),
      keyId: `key-${deviceId}`,
      scopes: ["sync:read", "sync:write"],
    }),
  );
  const principal = await authorizeDevice(client, session.token);
  if (!principal) throw new Error("device did not authorize");
  return { principal, token: session.token };
}

function change(
  entityId: string,
  baseVersion: number,
  extra: Partial<{
    entityType: string;
    op: "upsert" | "delete";
    payload: Record<string, unknown> | null;
  }> = {},
) {
  return {
    entityType: extra.entityType ?? "transactions",
    entityId,
    baseVersion,
    version: baseVersion + 1,
    op: extra.op ?? ("upsert" as const),
    payload: extra.payload === undefined ? { amount: "1.00" } : extra.payload,
    idempotencyKey: `key-${crypto.randomUUID()}`,
  };
}

/** A raw connection inside an open transaction, so a test controls when it commits. */
async function openTx(): Promise<pg.Client> {
  const raw = new pg.Client({ connectionString: dbUrl });
  await raw.connect();
  await raw.query("BEGIN");
  await raw.query("SELECT set_config('app.current_workspace', '1', true)");
  return raw;
}

const settled = (promise: Promise<unknown>, ms: number) =>
  Promise.race([
    promise.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
  ]);

beforeAll(async () => {
  postgres = await startTestPostgres();
  dbName = `penny_v3_sync_consistency_${Date.now()}`;
  dbUrl = await createDatabase(postgres.adminUrl, dbName);
  client = createPgClient({ connectionString: dbUrl, max: 8 });
  await runPostgresMigrations(client);
  await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
});

afterAll(async () => {
  await client?.close();
  if (dbName) await dropDatabase(postgres.adminUrl, dbName);
  await postgres?.stop();
});

describe("sync push ordering", () => {
  it("waits for another open sync writer in the workspace, whatever the entity", async () => {
    const { principal } = await device("Phone A");
    const raw = await openTx();
    try {
      await raw.query("SELECT pg_advisory_xact_lock(hashtextextended('sync:' || $1, 0))", ["1"]);
      const push = pushChanges(client, principal, {
        deviceId: principal.deviceId,
        changes: [change("order-1", 0)],
      });
      // Without the workspace lock this push commits a higher seq while the open writer is pending.
      expect(await settled(push, 400)).toBe(false);
      await raw.query("COMMIT");
      expect((await push).results[0]?.status).toBe("applied");
    } finally {
      await raw.end();
    }
  });

  it("does not deadlock on batches that touch the same entities in opposite order", async () => {
    const a = await device("Phone B");
    const b = await device("Phone C");
    for (let round = 0; round < 10; round += 1) {
      const x = `dl-${round}-x`;
      const y = `dl-${round}-y`;
      const results = await Promise.allSettled([
        pushChanges(client, a.principal, {
          deviceId: a.principal.deviceId,
          changes: [change(x, 0), change(y, 0)],
        }),
        pushChanges(client, b.principal, {
          deviceId: b.principal.deviceId,
          changes: [change(y, 0), change(x, 0)],
        }),
      ]);
      expect(results.map((result) => result.status)).toEqual(["fulfilled", "fulfilled"]);
    }
  });

  it("returns the device's pull cursor from a push instead of its own seq", async () => {
    const { principal } = await device("Phone D");
    const other = await device("Phone E");
    const first = await pushChanges(client, principal, {
      deviceId: principal.deviceId,
      changes: [change("cursor-1", 0)],
    });
    expect(first.cursor).toBe("0");

    const pulled = await pullChanges(client, principal, "0", 500);
    expect(pulled.hasMore).toBe(false);
    await pushChanges(client, other.principal, {
      deviceId: other.principal.deviceId,
      changes: [change("cursor-2", 0)],
    });
    const second = await pushChanges(client, principal, {
      deviceId: principal.deviceId,
      changes: [change("cursor-3", 0)],
    });
    expect(second.cursor).toBe(pulled.cursor);
    const next = await pullChanges(client, principal, second.cursor, 500);
    expect(next.records.map((row) => row.entityId)).toEqual(["cursor-2", "cursor-3"]);
  });

  it("pages every applied change in numeric seq order past seq 10", async () => {
    const { principal } = await device("Phone P");
    const all = await pullChanges(client, principal, "0", 500);
    expect(all.records.length).toBeGreaterThan(10);
    const paged: string[] = [];
    let cursor = "0";
    for (let page = 0; page < 100; page += 1) {
      const result = await pullChanges(client, principal, cursor, 3);
      paged.push(...result.records.map((row) => row.seq));
      cursor = result.cursor;
      if (!result.hasMore) break;
    }
    const numeric = all.records.map((row) => row.seq).sort((a, b) => Number(a) - Number(b));
    expect(all.records.map((row) => row.seq)).toEqual(numeric);
    expect(paged).toEqual(numeric);
  });
});

describe("sync conflicts", () => {
  it("keeps a delete as a delete through review and accept_local", async () => {
    const { principal } = await device("Phone F");
    await pushChanges(client, principal, {
      deviceId: principal.deviceId,
      changes: [change("del-1", 0)],
    });
    const stale = await pushChanges(client, principal, {
      deviceId: principal.deviceId,
      changes: [change("del-1", 0, { op: "delete", payload: null })],
    });
    const conflictId = stale.results[0]?.conflictId ?? "";
    expect(stale.results[0]?.status).toBe("review");
    const listed = (await listWorkspaceConflicts(client, "1")).find((row) => row.id === conflictId);
    expect(listed).toMatchObject({ op: "delete", payload: null });

    const accepted = await resolveWorkspaceConflict(client, "1", conflictId, "accept_local");
    expect(accepted).toMatchObject({ moved: false, result: { status: "resolved", version: 2 } });
    const pulled = await pullChanges(client, principal, "0", 500);
    expect(pulled.records.filter((row) => row.entityId === "del-1").at(-1)).toMatchObject({
      version: 2,
      op: "delete",
      payload: null,
    });
  });

  it("holds a money change whose base version is ahead of the server for review", async () => {
    expect(
      decideSyncConflict({ entityType: "transactions", baseVersion: 5, serverVersion: 1 }),
    ).toBe("review");
    expect(conflictReason({ entityType: "transactions", baseVersion: 5, serverVersion: 1 })).toBe(
      "base_version_ahead",
    );
    expect(
      decideSyncConflict({ entityType: "workspace_theme", baseVersion: 5, serverVersion: 1 }),
    ).toBe("apply");
    expect(
      decideSyncConflict({ entityType: "transactions", baseVersion: 1, serverVersion: 1 }),
    ).toBe("apply");

    const { principal } = await device("Phone G");
    await pushChanges(client, principal, {
      deviceId: principal.deviceId,
      changes: [change("ahead-1", 0, { payload: { amount: "10.00" } })],
    });
    const forged = await pushChanges(client, principal, {
      deviceId: principal.deviceId,
      changes: [change("ahead-1", 7, { payload: { amount: "999.00" } })],
    });
    expect(forged.results[0]?.status).toBe("review");
    const entity = await withWorkspace(client, 1, (tx) =>
      tx.get<{ version: string }>(
        "SELECT version::text AS version FROM sync_entities WHERE entity_id = 'ahead-1'",
      ),
    );
    expect(entity?.version).toBe("1");
  });

  it("answers 400 to a conflict id that is not valid percent-encoding", async () => {
    const { token } = await device("Phone H");
    const api = await startSyncApi({ client, port: 0 });
    try {
      const response = await fetch(`${api.url}/api/sync/conflicts/%E0/resolve`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ resolution: "keep_server" }),
      });
      expect(response.status).toBe(400);
    } finally {
      await api.close();
    }
  });
});

describe("synced preferences", () => {
  it("lets only one of two writers with the same expected revision win", async () => {
    const raw = await openTx();
    try {
      // A concurrent first write that has passed its revision check but not committed yet.
      await raw.query(
        "INSERT INTO synced_preferences (workspace_id, profile, key, value, revision) VALUES (1, 'local', 'journal', $1, 1)",
        [JSON.stringify({ by: "first" })],
      );
      const second = setPreference(client, "1", "local", "journal", 0, { by: "second" });
      second.catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await raw.query("COMMIT");
      await expect(second).rejects.toMatchObject({ code: "conflict" });
    } finally {
      await raw.end();
    }
    const stored = await withWorkspace(client, 1, (tx) =>
      tx.get<{ value: string; revision: number }>(
        "SELECT value, revision FROM synced_preferences WHERE workspace_id = 1 AND profile = 'local' AND key = 'journal'",
      ),
    );
    expect(stored).toEqual({ value: JSON.stringify({ by: "first" }), revision: 1 });
  });
});
