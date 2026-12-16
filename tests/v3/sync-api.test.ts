import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authorizeDevice,
  createDeviceSession,
  createPgClient,
  listDevices,
  listWorkspaceConflicts,
  resolveWorkspaceConflict,
  revokeDevice,
  revokeDeviceToken,
  runPostgresMigrations,
  startSyncApi,
  withWorkspace,
  type SqlClient,
  type SyncApi,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

describe("sync API", () => {
  let postgres: TestPostgres;
  let dbName = "";
  let client: SqlClient;
  let api: SyncApi;
  let token = "";
  let deviceId = "";

  const authFor = (value: string) => ({
    authorization: `Bearer ${value}`,
    "content-type": "application/json",
  });
  const auth = () => authFor(token);

  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_sync_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 6 });
    await runPostgresMigrations(client);
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    deviceId = crypto.randomUUID();
    const session = await withWorkspace(client, 1, (tx) =>
      createDeviceSession(tx, {
        workspaceId: 1,
        deviceId,
        name: "Phone",
        platform: "ios",
        publicKey: Buffer.from("public-key"),
        keyId: `key-${deviceId}`,
        scopes: ["sync:read", "sync:write"],
      }),
    );
    token = session.token;
    api = await startSyncApi({ client, port: 0 });
  });

  afterAll(async () => {
    await api?.close();
    await client?.close();
    if (dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
  });

  it("applies metadata, replays idempotently and pulls changes", async () => {
    const first = await fetch(`${api.url}/api/sync/push`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        deviceId,
        changes: [
          {
            entityType: "workspace_theme",
            entityId: "1",
            baseVersion: 0,
            version: 1,
            op: "upsert",
            payload: { theme: "dark" },
            idempotencyKey: "device-1-theme-1",
          },
        ],
      }),
    });
    expect(first.status).toBe(200);
    const firstBody = await first.json();
    expect(firstBody.results[0]).toMatchObject({ status: "applied" });

    const replay = await fetch(`${api.url}/api/sync/push`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        deviceId,
        changes: [
          {
            entityType: "workspace_theme",
            entityId: "1",
            baseVersion: 0,
            version: 1,
            op: "upsert",
            payload: { theme: "dark" },
            idempotencyKey: "device-1-theme-1",
          },
        ],
      }),
    });
    const replayBody = await replay.json();
    expect(replayBody.results[0]).toMatchObject({
      status: "applied",
      seq: firstBody.results[0].seq,
    });

    const pull = await fetch(`${api.url}/api/sync/pull?cursor=0`, { headers: auth() });
    expect(pull.status).toBe(200);
    const pulled = await pull.json();
    expect(pulled.records).toHaveLength(1);
    expect(pulled.records[0]).toMatchObject({
      entityType: "workspace_theme",
      entityId: "1",
      payload: { theme: "dark" },
    });
    expect(pulled.hasMore).toBe(false);
  });

  it("holds an older money change for review and lists the conflict", async () => {
    const base = {
      deviceId,
      changes: [
        {
          entityType: "transactions",
          entityId: "42",
          baseVersion: 0,
          version: 1,
          op: "upsert",
          payload: { amount: "10.00" },
          idempotencyKey: "device-1-txn-42-a",
        },
      ],
    };
    const applied = await fetch(`${api.url}/api/sync/push`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify(base),
    });
    expect((await applied.json()).results[0].status).toBe("applied");

    const stale = await fetch(`${api.url}/api/sync/push`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        deviceId,
        changes: [
          {
            ...base.changes[0],
            idempotencyKey: "device-1-txn-42-b",
            payload: { amount: "99.00" },
          },
        ],
      }),
    });
    expect(stale.status).toBe(200);
    const staleBody = await stale.json();
    expect(staleBody.results[0].status).toBe("review");
    expect(staleBody.results[0].conflictId).toMatch(/[0-9a-f-]{36}/);

    const conflicts = await fetch(`${api.url}/api/sync/conflicts`, { headers: auth() });
    const conflictBody = await conflicts.json();
    expect(conflictBody.conflicts).toHaveLength(1);
    const conflict = conflictBody.conflicts[0];
    expect(conflict).toMatchObject({
      entityType: "transactions",
      entityId: "42",
      baseVersion: 0,
      serverVersion: 1,
      op: "upsert",
      payload: { amount: "99.00" },
      reason: "money_version_changed",
      status: "open",
      deviceId,
      resolvedAt: null,
    });

    const kept = await fetch(`${api.url}/api/sync/conflicts/${conflict.id}/resolve`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ resolution: "keep_server" }),
    });
    expect(kept.status).toBe(200);
    expect(await kept.json()).toEqual({ conflictId: conflict.id, status: "rejected" });

    const after = await fetch(`${api.url}/api/sync/conflicts`, { headers: auth() });
    expect((await after.json()).conflicts).toEqual([]);
    const audit = await withWorkspace(client, 1, (tx) =>
      tx.get<{ n: string }>(
        "SELECT count(*)::text AS n FROM audit_log WHERE action = 'sync.conflict.keep_server'",
      ),
    );
    expect(audit?.n).toBe("1");

    const pull = await fetch(`${api.url}/api/sync/pull?cursor=0`, { headers: auth() });
    const pulled = await pull.json();
    expect(pulled.records.filter((row: { entityId: string }) => row.entityId === "42")).toEqual([
      expect.objectContaining({
        entityId: "42",
        version: 1,
        payload: { amount: "10.00" },
      }),
    ]);
  });

  it("accepts the local value as the next server version and writes an audit", async () => {
    const push = async (key: string, payload: Record<string, unknown>) => {
      const response = await fetch(`${api.url}/api/sync/push`, {
        method: "POST",
        headers: auth(),
        body: JSON.stringify({
          deviceId,
          changes: [
            {
              entityType: "transactions",
              entityId: "43",
              baseVersion: 0,
              version: 1,
              op: "upsert",
              payload,
              idempotencyKey: key,
            },
          ],
        }),
      });
      return response.json();
    };
    expect((await push("device-1-txn-43-a", { amount: "20.00" })).results[0].status).toBe(
      "applied",
    );
    const stale = await push("device-1-txn-43-b", { amount: "25.00" });
    expect(stale.results[0].status).toBe("review");
    const conflictId = stale.results[0].conflictId as string;

    const resolve = () =>
      fetch(`${api.url}/api/sync/conflicts/${conflictId}/resolve`, {
        method: "POST",
        headers: auth(),
        body: JSON.stringify({ resolution: "accept_local" }),
      });

    const accepted = await resolve();
    expect(accepted.status).toBe(200);
    const acceptedBody = await accepted.json();
    expect(acceptedBody).toMatchObject({
      conflictId,
      status: "resolved",
      version: 2,
    });
    expect(acceptedBody.seq).toMatch(/^\d+$/);

    const again = await resolve();
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(acceptedBody);

    const conflicts = await fetch(`${api.url}/api/sync/conflicts`, { headers: auth() });
    expect((await conflicts.json()).conflicts).toEqual([]);

    const pull = await fetch(`${api.url}/api/sync/pull?cursor=0`, { headers: auth() });
    const pulled = await pull.json();
    expect(pulled.records.filter((row: { entityId: string }) => row.entityId === "43")).toEqual([
      expect.objectContaining({
        entityId: "43",
        version: 1,
        payload: { amount: "20.00" },
      }),
      expect.objectContaining({
        entityId: "43",
        version: 2,
        payload: { amount: "25.00" },
      }),
    ]);

    const audit = await withWorkspace(client, 1, (tx) =>
      tx.get<{ n: string }>(
        "SELECT count(*)::text AS n FROM audit_log WHERE action = 'sync.conflict.accept_local'",
      ),
    );
    expect(audit?.n).toBe("1");
  });

  it("refreshes a conflict that moved again instead of overwriting", async () => {
    const push = async (key: string, baseVersion: number, version: number, amount: string) => {
      const response = await fetch(`${api.url}/api/sync/push`, {
        method: "POST",
        headers: auth(),
        body: JSON.stringify({
          deviceId,
          changes: [
            {
              entityType: "transactions",
              entityId: "44",
              baseVersion,
              version,
              op: "upsert",
              payload: { amount },
              idempotencyKey: key,
            },
          ],
        }),
      });
      return response.json();
    };
    expect((await push("device-1-txn-44-a", 0, 1, "10.00")).results[0].status).toBe("applied");
    const stale = await push("device-1-txn-44-b", 0, 1, "11.00");
    expect(stale.results[0].status).toBe("review");
    const conflictId = stale.results[0].conflictId as string;
    expect((await push("device-1-txn-44-c", 1, 2, "12.00")).results[0].status).toBe("applied");

    const moved = await fetch(`${api.url}/api/sync/conflicts/${conflictId}/resolve`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ resolution: "accept_local" }),
    });
    expect(moved.status).toBe(409);
    expect(await moved.json()).toMatchObject({ code: "conflict_moved", serverVersion: 2 });

    const conflicts = await fetch(`${api.url}/api/sync/conflicts`, { headers: auth() });
    expect((await conflicts.json()).conflicts[0]).toMatchObject({
      entityId: "44",
      serverVersion: 2,
      status: "open",
    });

    const kept = await fetch(`${api.url}/api/sync/conflicts/${conflictId}/resolve`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ resolution: "keep_server" }),
    });
    expect(kept.status).toBe(200);
    expect(await kept.json()).toEqual({ conflictId, status: "rejected" });
  });

  it("rejects a resolution from another device", async () => {
    const otherId = crypto.randomUUID();
    const other = await withWorkspace(client, 1, (tx) =>
      createDeviceSession(tx, {
        workspaceId: 1,
        deviceId: otherId,
        name: "Tablet",
        platform: "android",
        publicKey: Buffer.from("other-public-key"),
        keyId: `key-${otherId}`,
        scopes: ["sync:read", "sync:write"],
      }),
    );
    const pushed = await fetch(`${api.url}/api/sync/push`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        deviceId,
        changes: [
          {
            entityType: "transactions",
            entityId: "45",
            baseVersion: 0,
            version: 1,
            op: "upsert",
            payload: { amount: "5.00" },
            idempotencyKey: "device-1-txn-45-a",
          },
        ],
      }),
    });
    expect((await pushed.json()).results[0].status).toBe("applied");
    const stale = await fetch(`${api.url}/api/sync/push`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        deviceId,
        changes: [
          {
            entityType: "transactions",
            entityId: "45",
            baseVersion: 0,
            version: 1,
            op: "upsert",
            payload: { amount: "6.00" },
            idempotencyKey: "device-1-txn-45-b",
          },
        ],
      }),
    });
    const conflictId = (await stale.json()).results[0].conflictId as string;

    const denied = await fetch(`${api.url}/api/sync/conflicts/${conflictId}/resolve`, {
      method: "POST",
      headers: authFor(other.token),
      body: JSON.stringify({ resolution: "accept_local" }),
    });
    expect(denied.status).toBe(403);

    const invalid = await fetch(`${api.url}/api/sync/conflicts/${conflictId}/resolve`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ resolution: "merge" }),
    });
    expect(invalid.status).toBe(400);
  });

  it("lets the local owner list and resolve a conflict without a device token", async () => {
    const conflicts = await listWorkspaceConflicts(client, "1");
    const conflict = conflicts.find((row) => row.entityId === "45");
    expect(conflict).toBeDefined();
    const resolved = await resolveWorkspaceConflict(
      client,
      "1",
      conflict?.id ?? "",
      "keep_server",
      "user",
    );
    expect(resolved).toMatchObject({ moved: false, result: { status: "rejected" } });
    expect((await listWorkspaceConflicts(client, "1")).some((row) => row.id === conflict?.id)).toBe(
      false,
    );
    const audit = await withWorkspace(client, 1, (tx) =>
      tx.get<{ actor: string }>(
        "SELECT actor FROM audit_log WHERE action = 'sync.conflict.keep_server' ORDER BY id DESC LIMIT 1",
      ),
    );
    expect(audit?.actor).toBe("user");
  });

  it("lists device metadata without the token or its hash and revokes a device", async () => {
    const otherId = crypto.randomUUID();
    await withWorkspace(client, 1, (tx) =>
      createDeviceSession(tx, {
        workspaceId: 1,
        deviceId: otherId,
        name: "Tablet",
        platform: "android",
        publicKey: Buffer.from("tablet-public-key"),
        keyId: `key-${otherId}`,
        scopes: ["sync:read", "sync:write"],
      }),
    );

    const devices = await withWorkspace(client, 1, (tx) => listDevices(tx, 1));
    const tablet = devices.find((device) => device.id === otherId);
    expect(tablet).toMatchObject({
      name: "Tablet",
      platform: "android",
      keyId: `key-${otherId}`,
    });
    expect(tablet?.tokens[0]?.scopes).toEqual(["sync:read", "sync:write"]);
    expect(JSON.stringify(devices)).not.toMatch(/pnd_|token_hash|hashDeviceToken/);

    await withWorkspace(client, 1, (tx) => revokeDevice(tx, otherId, 1));
    const after = await withWorkspace(client, 1, (tx) => listDevices(tx, 1));
    expect(after.some((device) => device.id === otherId)).toBe(false);
  });

  it("derives device and token activity from a successful authentication", async () => {
    const id = crypto.randomUUID();
    const session = await withWorkspace(client, 1, (tx) =>
      createDeviceSession(tx, {
        workspaceId: 1,
        deviceId: id,
        name: "Watch",
        platform: "android",
        publicKey: Buffer.from("watch-public-key"),
        keyId: `key-${id}`,
        scopes: ["sync:read"],
      }),
    );
    const before = await withWorkspace(client, 1, (tx) => listDevices(tx, 1));
    expect(before.find((device) => device.id === id)?.lastSeenAt).toBeNull();

    expect(await authorizeDevice(client, session.token)).not.toBeNull();
    const after = await withWorkspace(client, 1, (tx) => listDevices(tx, 1));
    const device = after.find((row) => row.id === id);
    expect(device?.lastSeenAt).not.toBeNull();
    expect(device?.tokens[0]?.lastUsedAt).not.toBeNull();
  });

  it("refuses to revoke another workspace's device or token", async () => {
    await client.query(
      "INSERT INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other') ON CONFLICT (id) DO NOTHING",
    );
    const id = crypto.randomUUID();
    const session = await withWorkspace(client, 2, (tx) =>
      createDeviceSession(tx, {
        workspaceId: 2,
        deviceId: id,
        name: "Other phone",
        platform: "ios",
        publicKey: Buffer.from("other-public-key"),
        keyId: `key-${id}`,
        scopes: ["sync:read", "sync:write"],
      }),
    );

    expect(await withWorkspace(client, 1, (tx) => revokeDevice(tx, id, 1))).toBe(false);
    expect(await authorizeDevice(client, session.token)).not.toBeNull();
    expect(
      (await withWorkspace(client, 1, (tx) => listDevices(tx, 1))).some((row) => row.id === id),
    ).toBe(false);

    expect(await withWorkspace(client, 2, (tx) => revokeDevice(tx, id, 2))).toBe(true);
    expect(await authorizeDevice(client, session.token)).toBeNull();
  });

  it("rejects a missing or revoked token and a mismatched device", async () => {
    const missing = await fetch(`${api.url}/api/sync/pull?cursor=0`);
    expect(missing.status).toBe(401);

    const mismatch = await fetch(`${api.url}/api/sync/push`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        deviceId: crypto.randomUUID(),
        changes: [
          {
            entityType: "workspace_theme",
            entityId: "1",
            baseVersion: 1,
            version: 2,
            op: "upsert",
            payload: {},
            idempotencyKey: "device-x-theme-1",
          },
        ],
      }),
    });
    expect(mismatch.status).toBe(403);

    expect(await revokeDeviceToken(client, token)).toBe(true);
    const revoked = await fetch(`${api.url}/api/sync/pull?cursor=0`, { headers: auth() });
    expect(revoked.status).toBe(401);
  });
});
