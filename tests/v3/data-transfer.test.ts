import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authorizeDevice,
  createAccount,
  createDeviceSession,
  createManualTransaction,
  createPgClient,
  ensureWorkspace,
  exportWorkspaceData,
  previewWorkspaceWipe,
  runPostgresMigrations,
  wipeWorkspaceData,
  withWorkspace,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

describe("v3 export and wipe", () => {
  let postgres: TestPostgres;
  let dbName = "";
  let client: SqlClient;
  let token = "";
  let devicesGet: (request: Request) => Promise<Response>;
  let devicesPost: (request: Request) => Promise<Response>;

  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_transfer_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 6 });
    await runPostgresMigrations(client);
    const home = await ensureWorkspace(client, { name: "Home", slug: "home" });
    await ensureWorkspace(client, { name: "Other", slug: "other" });
    const account = await createAccount(client, home.workspaceId, { label: "Cash" });
    await createManualTransaction(client, home.workspaceId, {
      accountNumber: account.number,
      date: "2026-12-01",
      description: "Test purchase",
      amount: "10.00",
      kind: "expense",
      categoryId: null,
    });
    const otherAccount = await createAccount(client, "2", { label: "Other cash" });
    await createManualTransaction(client, "2", {
      accountNumber: otherAccount.number,
      date: "2026-12-01",
      description: "Other workspace",
      amount: "99.00",
      kind: "expense",
      categoryId: null,
    });
    const device = await withWorkspace(client, home.workspaceId, (tx) =>
      createDeviceSession(tx, {
        workspaceId: home.workspaceId,
        deviceId: crypto.randomUUID(),
        name: "Phone",
        platform: "ios",
        publicKey: Buffer.from("public-key"),
        keyId: `key-${crypto.randomUUID()}`,
        scopes: ["sync:read", "sync:write"],
      }),
    );
    token = device.token;
    process.env.PENNY_DATABASE_URL = url;
    const exportRoute = await import("../../src/app/api/v3/data/export/route");
    const wipeRoute = await import("../../src/app/api/v3/data/wipe/route");
    devicesGet = exportRoute.GET;
    devicesPost = wipeRoute.POST;
  });

  afterAll(async () => {
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await client?.close();
    if (dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
  });

  it("exports business rows for one workspace without secrets or the other workspace", async () => {
    const data = await exportWorkspaceData(client, "1");
    expect(data.format).toBe("penny-workspace-v3");
    expect(data.workspace?.name).toBe("Home");
    expect(data.tables.accounts).toHaveLength(1);
    expect(data.tables.transactions).toHaveLength(1);
    expect(JSON.stringify(data)).not.toMatch(/pnd_|token_hash|public_key|encrypted/);
    expect(JSON.stringify(data)).not.toContain("Other workspace");
  });

  it("previews the exact rows and requires the typed confirmation", async () => {
    const preview = await previewWorkspaceWipe(client, "1");
    expect(preview.totalRows).toBeGreaterThan(0);
    expect(preview.tables.some((row) => row.table === "transactions" && row.rows === 1)).toBe(true);
    expect(await wipeWorkspaceData(client, "1", { confirm: "wrong" })).toEqual({
      kind: "blocked",
    });
  });

  it("serves export and dry-run through the API handlers", async () => {
    const exported = await devicesGet(
      new Request("http://localhost/api/v3/data/export", {
        headers: { "x-workspace-id": "1" },
      }),
    );
    expect(exported.status).toBe(200);
    expect(exported.headers.get("content-disposition")).toContain("penny-workspace-");
    expect(((await exported.json()) as { format: string }).format).toBe("penny-workspace-v3");

    const preview = await devicesPost(
      new Request("http://localhost/api/v3/data/wipe", {
        method: "POST",
        headers: {
          "x-workspace-id": "1",
          "content-type": "application/json",
          "idempotency-key": "test-wipe-preview",
        },
        body: JSON.stringify({ dryRun: true }),
      }),
    );
    expect(preview.status).toBe(200);
    expect(((await preview.json()) as { totalRows: number }).totalRows).toBeGreaterThan(0);

    const invalid = await devicesPost(
      new Request("http://localhost/api/v3/data/wipe", {
        method: "POST",
        headers: {
          "x-workspace-id": "1",
          "content-type": "application/json",
          "idempotency-key": "test-wipe-invalid",
        },
        body: JSON.stringify({ confirm: "wrong" }),
      }),
    );
    expect(invalid.status).toBe(400);
  });

  it("deletes nothing when the backup before a wipe fails", async () => {
    const before = await previewWorkspaceWipe(client, "1");
    await expect(
      wipeWorkspaceData(
        client,
        "1",
        { confirm: "delete" },
        {
          beforeDelete: () => {
            throw new Error("pg_dump failed");
          },
        },
      ),
    ).rejects.toThrow("pg_dump failed");
    expect((await previewWorkspaceWipe(client, "1")).totalRows).toBe(before.totalRows);
  });

  it("wipes the data but keeps the workspace, profiles and categories", async () => {
    const outcome = await wipeWorkspaceData(client, "1", { confirm: "delete" });
    expect(outcome.kind).toBe("wiped");
    if (outcome.kind !== "wiped") throw new Error("wipe was blocked");
    expect(outcome.result.deletedRows).toBeGreaterThan(0);
    const counts = await withWorkspace(client, "1", async (tx) => {
      const count = async (table: string) =>
        (
          await tx.get<{ n: string }>(
            `SELECT count(*)::text AS n FROM ${table} WHERE workspace_id = $1`,
            ["1"],
          )
        )?.n;
      return {
        transactions: await count("transactions"),
        accounts: await count("accounts"),
        profiles: await count("profiles"),
        categories: await count("categories"),
        wipe: (
          await tx.get<{ n: string }>(
            "SELECT count(*)::text AS n FROM audit_log WHERE workspace_id = $1 AND action = 'data.wipe'",
            ["1"],
          )
        )?.n,
      };
    });
    expect(counts).toMatchObject({ transactions: "0", accounts: "0", wipe: "1" });
    expect(Number(counts.profiles)).toBeGreaterThan(0);
    expect(Number(counts.categories)).toBeGreaterThan(0);
    expect(await authorizeDevice(client, token)).toBeNull();
    expect(
      (
        await withWorkspace(client, "2", (tx) =>
          tx.get<{ n: string }>(
            "SELECT count(*)::text AS n FROM transactions WHERE workspace_id = $1",
            ["2"],
          ),
        )
      )?.n,
    ).toBe("1");
  });
});
