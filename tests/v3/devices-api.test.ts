import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authorizeDevice,
  createPgClient,
  runPostgresMigrations,
  withWorkspace,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

describe("device API handlers", () => {
  let postgres: TestPostgres;
  let dbName = "";
  let client: SqlClient;
  let devicesGet: (request: Request) => Promise<Response>;
  let devicesPost: (request: Request) => Promise<Response>;
  let devicesDelete: (
    request: Request,
    context: { params: Promise<{ id: string }> },
  ) => Promise<Response>;

  const request = (method: string, workspace: string, body?: unknown) =>
    new Request("http://localhost/api/v3/devices", {
      method,
      headers: { "x-workspace-id": workspace, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_devices_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 6 });
    await runPostgresMigrations(client);
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other')");
    process.env.PENNY_DATABASE_URL = url;
    const devices = await import("../../src/app/api/v3/devices/route");
    const device = await import("../../src/app/api/v3/devices/[id]/route");
    devicesGet = devices.GET;
    devicesPost = devices.POST;
    devicesDelete = device.DELETE;
  });

  afterAll(async () => {
    const pool = (globalThis as { __pennyV3Db?: SqlClient }).__pennyV3Db;
    await pool?.close();
    (globalThis as { __pennyV3Db?: SqlClient }).__pennyV3Db = undefined;
    delete process.env.PENNY_DATABASE_URL;
    await client?.close();
    if (dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
  });

  it("rejects invalid input and unknown ids", async () => {
    const invalid = await devicesPost(request("POST", "1", { name: "", platform: "watch" }));
    expect(invalid.status).toBe(400);

    const missing = await devicesDelete(request("DELETE", "1"), {
      params: Promise.resolve({ id: "not-a-uuid" }),
    });
    expect(missing.status).toBe(400);
  });

  it("creates a 30-day token, lists it without secrets and revokes it only in its workspace", async () => {
    const created = await devicesPost(request("POST", "1", { name: "Phone", platform: "ios" }));
    expect(created.status).toBe(200);
    const pair = (await created.json()) as { deviceId: string; token: string; expiresAt: string };
    expect(pair.token).toMatch(/^pnd_/);
    const ttl = new Date(pair.expiresAt).getTime() - Date.now();
    expect(ttl).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);
    expect(ttl).toBeLessThanOrEqual(30 * 24 * 60 * 60 * 1000);

    const listed = await devicesGet(request("GET", "1"));
    const listBody = (await listed.json()) as {
      devices: Array<{ id: string; name: string; tokens: unknown[] }>;
    };
    expect(listBody.devices.find((device) => device.id === pair.deviceId)?.name).toBe("Phone");
    expect(JSON.stringify(listBody)).not.toMatch(/pnd_|token_hash/);

    const cross = await devicesDelete(request("DELETE", "2"), {
      params: Promise.resolve({ id: pair.deviceId }),
    });
    expect(cross.status).toBe(404);
    expect(await authorizeDevice(client, pair.token)).not.toBeNull();

    const own = await devicesDelete(request("DELETE", "1"), {
      params: Promise.resolve({ id: pair.deviceId }),
    });
    expect(own.status).toBe(200);
    expect(await authorizeDevice(client, pair.token)).toBeNull();

    const audit = await withWorkspace(client, 1, (tx) =>
      tx.get<{ created: string; revoked: string }>(
        `SELECT
           count(*) FILTER (WHERE action = 'device.create')::text AS created,
           count(*) FILTER (WHERE action = 'device.revoke')::text AS revoked
         FROM audit_log WHERE workspace_id = 1`,
      ),
    );
    expect(audit).toEqual({ created: "1", revoked: "1" });
  });
});
