import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  collectDiagnostics,
  createAccount,
  createDeviceSession,
  createManualTransaction,
  createPgClient,
  ensureWorkspace,
  runPostgresMigrations,
  withWorkspace,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

describe("v3 diagnostics", () => {
  let postgres: TestPostgres;
  let dbName = "";
  let client: SqlClient;
  let getBundle: (request: Request) => Promise<Response>;
  let token = "";

  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_diagnostics_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 6 });
    await runPostgresMigrations(client);
    const home = await ensureWorkspace(client, { name: "Home", slug: "home" });
    await ensureWorkspace(client, { name: "Other", slug: "other" });
    const account = await createAccount(client, home.workspaceId, { label: "Secret Account" });
    await createManualTransaction(client, home.workspaceId, {
      accountNumber: account.number,
      date: "2026-12-01",
      description: "Secret Merchant",
      amount: "1234.56",
      kind: "expense",
      categoryId: null,
    });
    const device = await withWorkspace(client, home.workspaceId, (tx) =>
      createDeviceSession(tx, {
        workspaceId: home.workspaceId,
        deviceId: crypto.randomUUID(),
        name: "Secret Phone",
        platform: "ios",
        publicKey: Buffer.from("secret-public-key"),
        keyId: `key-${crypto.randomUUID()}`,
        scopes: ["sync:read"],
      }),
    );
    token = device.token;
    await withWorkspace(client, "1", async (tx) => {
      await tx.query(
        `INSERT INTO push_subscriptions (workspace_id, endpoint, p256dh, auth)
         VALUES (1, 'https://secret.example/endpoint', 'p256dh-secret', 'auth-secret')`,
      );
    });
    process.env.PENNY_DATABASE_URL = url;
    const route = await import("../../src/app/api/v3/diagnostics/route");
    getBundle = route.GET;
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

  it("returns schema and workspace counts without names, amounts, tokens or endpoints", async () => {
    const bundle = await collectDiagnostics(client, "1", { version: "test", actor: "tester" });
    expect(bundle.format).toBe("penny-diagnostics-v1");
    expect(bundle.schema).toMatchObject({
      migrations: 11,
      tables: 129,
      policies: 102,
      lastMigration: "0011_sync_conflict_op.sql",
    });
    expect(bundle.schema.rlsTables).toBeGreaterThan(0);
    expect(bundle.schema.forcedRlsTables).toBeGreaterThan(0);
    expect(bundle.workspace).toMatchObject({
      accounts: 1,
      transactions: 1,
      devices: 1,
      openConflicts: 0,
      pushSubscriptions: 1,
    });
    expect(bundle.providers).toMatchObject({ rows: 0, failing: 0, coolingDown: 0 });
    const json = JSON.stringify(bundle);
    expect(json).not.toContain("Secret Account");
    expect(json).not.toContain("Secret Merchant");
    expect(json).not.toContain("Secret Phone");
    expect(json).not.toContain(token);
    expect(json).not.toContain("secret.example");
    expect(json).not.toContain("p256dh-secret");
    expect(json).not.toContain("auth-secret");
    const audit = await withWorkspace(client, "1", (tx) =>
      tx.get<{ n: string }>(
        "SELECT count(*)::text AS n FROM audit_log WHERE action = 'diagnostics.export'",
      ),
    );
    expect(audit?.n).toBe("1");
  });

  it("serves the bundle as a no-store download through the handler", async () => {
    const response = await getBundle(
      new Request("http://localhost/api/v3/diagnostics", {
        headers: { "x-workspace-id": "1", "x-penny-user": "tester" },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain("penny-diagnostics-");
    const body = (await response.json()) as { format: string; schema: { migrations: number } };
    expect(body.format).toBe("penny-diagnostics-v1");
    expect(body.schema.migrations).toBe(11);
  });
});
