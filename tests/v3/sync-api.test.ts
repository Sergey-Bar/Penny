import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createDeviceSession,
  createPgClient,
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

  const auth = () => ({ authorization: `Bearer ${token}`, "content-type": "application/json" });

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
    expect(conflictBody.conflicts[0]).toMatchObject({
      entity_type: "transactions",
      entity_id: "42",
      base_version: "0",
      server_version: "1",
      reason: "money_version_changed",
      status: "open",
    });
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
