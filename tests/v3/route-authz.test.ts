import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addWorkspaceMember,
  authenticatePlatformUser,
  createPlatformUser,
  createDeviceSession,
  revokeAllPlatformSessions,
  withWorkspaceTransaction,
  type SqlClient,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

describe("v3 route authorization matrix", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let tokens: {
    admin: string;
    viewer: string;
    editor: string;
    foreign: string;
    adminId: number;
    viewerId: number;
  };
  let deviceToken: string;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_authz");
    client = testDb.owner;
    await client.query(
      "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home'), (2, 'Other', 'other')",
    );
    const adminId = await createPlatformUser(client, {
      name: "Owner",
      username: "owner",
      password: "a-long-owner-password",
      admin: true,
    });
    const viewerId = await createPlatformUser(client, {
      name: "Viewer",
      username: "viewer",
      password: "a-long-viewer-password",
    });
    const editorId = await createPlatformUser(client, {
      name: "Editor",
      username: "editor",
      password: "a-long-editor-password",
    });
    const foreignId = await createPlatformUser(client, {
      name: "Foreign",
      username: "foreign",
      password: "a-long-foreign-password",
    });
    await addWorkspaceMember(client, viewerId, 1, "viewer");
    await addWorkspaceMember(client, editorId, 1, "editor");
    await addWorkspaceMember(client, foreignId, 2, "editor");

    const login = async (username: string, password: string, ip: string) => {
      const result = await authenticatePlatformUser(client, {
        username,
        password,
        ip,
        meta: { userAgent: "test" },
      });
      if (!("token" in result)) throw new Error("login failed");
      return result.token;
    };
    tokens = {
      admin: await login("owner", "a-long-owner-password", "10.0.0.1"),
      viewer: await login("viewer", "a-long-viewer-password", "10.0.0.2"),
      editor: await login("editor", "a-long-editor-password", "10.0.0.3"),
      foreign: await login("foreign", "a-long-foreign-password", "10.0.0.4"),
      adminId,
      viewerId,
    };

    const device = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      createDeviceSession(tx, {
        workspaceId: "1",
        deviceId: crypto.randomUUID(),
        name: "Phone",
        platform: "ios",
        publicKey: Buffer.alloc(32, 7),
        keyId: "k1",
        scopes: ["sync:read", "sync:write"],
      }),
    );
    deviceToken = device.token;

    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterAll(async () => {
    delete process.env.PENNY_DATABASE_URL;
    if (globalThis.__pennyV3Db) {
      await globalThis.__pennyV3Db.client.close();
      globalThis.__pennyV3Db = undefined;
    }
    await testDb?.close();
    await stopSharedPostgres();
  });

  const cookie = (token: string) => `penny-user=${token}`;
  const baseHeaders = (cookieToken?: string, workspace = "1") => ({
    "content-type": "application/json",
    "x-workspace-id": workspace,
    ...(cookieToken ? { cookie: cookie(cookieToken) } : {}),
  });

  it("rejects unauthenticated requests once a real user exists", async () => {
    const accounts = await import("@/app/api/v3/accounts/route");
    const response = await callRoute(accounts.GET, "/api/v3/accounts", { headers: baseHeaders() });
    expect(response.status).toBe(401);
    expect(await readJson(response)).toMatchObject({ code: "unauthorized" });
  });

  it("allows viewers to read but not write", async () => {
    const accounts = await import("@/app/api/v3/accounts/route");
    const read = await callRoute(accounts.GET, "/api/v3/accounts", {
      headers: baseHeaders(tokens.viewer),
    });
    expect(read.status).toBe(200);
    const write = await callRoute(accounts.POST, "/api/v3/accounts", {
      method: "POST",
      headers: { ...baseHeaders(tokens.viewer), "idempotency-key": "viewer-write-1" },
      body: { label: "Viewer account" },
    });
    expect(write.status).toBe(403);
    expect(await readJson(write)).toMatchObject({ code: "forbidden" });
  });

  it("allows editors to write and records the actor/request id in audit_log", async () => {
    const accounts = await import("@/app/api/v3/accounts/route");
    const write = await callRoute(accounts.POST, "/api/v3/accounts", {
      method: "POST",
      headers: {
        ...baseHeaders(tokens.editor),
        "idempotency-key": "editor-write-1",
        "x-request-id": "req-authz-1",
      },
      body: { label: "Editor account", kind: "bank" },
    });
    expect(write.status).toBe(201);
    const body = await readJson<{ id: number }>(write);
    expect(body.id).toBeGreaterThan(0);
    const audit = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      tx.get<{ actor: string; actor_type: string; actor_id: string; request_id: string }>(
        "SELECT actor, actor_type, actor_id, request_id FROM audit_log WHERE action = 'account.create' ORDER BY id DESC LIMIT 1",
      ),
    );
    expect(audit?.actor).toMatch(/^user:\d+$/);
    expect(audit?.actor_type).toBe("user");
    expect(audit?.request_id).toBe("req-authz-1");
    expect(audit?.actor_id).toBe(audit?.actor);
  });

  it("enforces admin-only routes and returns stable error copy", async () => {
    const settings = await import("@/app/api/v3/settings/route");
    const editor = await callRoute(settings.PUT, "/api/v3/settings", {
      method: "PUT",
      headers: { ...baseHeaders(tokens.editor), "idempotency-key": "settings-editor-1" },
      body: {},
    });
    expect(editor.status).toBe(403);
    const admin = await callRoute(settings.PUT, "/api/v3/settings", {
      method: "PUT",
      headers: { ...baseHeaders(tokens.admin), "idempotency-key": "settings-admin-1" },
      body: {},
    });
    expect(admin.status).toBe(200);
    expect(admin.headers.get("cache-control")).toBe("no-store");
  });

  it("denies another workspace's member and body workspace spoofing", async () => {
    const accounts = await import("@/app/api/v3/accounts/route");
    const missingWorkspace = await callRoute(accounts.GET, "/api/v3/accounts", {
      headers: baseHeaders(tokens.admin, "999"),
    });
    expect(missingWorkspace.status).toBe(403);
    expect(await readJson(missingWorkspace)).toMatchObject({ code: "workspace-access-denied" });
    const foreign = await callRoute(accounts.GET, "/api/v3/accounts", {
      headers: baseHeaders(tokens.foreign, "1"),
    });
    expect(foreign.status).toBe(403);
    expect(await readJson(foreign)).toMatchObject({ code: "workspace-access-denied" });

    const own = await callRoute(accounts.GET, "/api/v3/accounts", {
      headers: baseHeaders(tokens.foreign, "2"),
    });
    expect(own.status).toBe(200);

    const spoof = await callRoute(accounts.POST, "/api/v3/accounts", {
      method: "POST",
      headers: { ...baseHeaders(tokens.editor, "1"), "idempotency-key": "spoof-1" },
      body: { label: "Spoof", workspaceId: 2 },
    });
    expect(spoof.status).toBe(403);
    expect(await readJson(spoof)).toMatchObject({ code: "workspace-access-denied" });
  });

  it("refuses device bearer tokens on household management routes", async () => {
    const accounts = await import("@/app/api/v3/accounts/route");
    const response = await callRoute(accounts.GET, "/api/v3/accounts", {
      headers: { ...baseHeaders(undefined, "1"), authorization: `Bearer ${deviceToken}` },
    });
    expect(response.status).toBe(403);
    expect(await readJson(response)).toMatchObject({ code: "forbidden" });

    const mismatch = await callRoute(accounts.GET, "/api/v3/accounts", {
      headers: { ...baseHeaders(undefined, "2"), authorization: `Bearer ${deviceToken}` },
    });
    expect(mismatch.status).toBe(403);
  });

  it("validates input as a typed 400 and malformed JSON as bad_json", async () => {
    const accounts = await import("@/app/api/v3/accounts/route");
    const invalid = await callRoute(accounts.POST, "/api/v3/accounts", {
      method: "POST",
      headers: { ...baseHeaders(tokens.editor), "idempotency-key": "invalid-1" },
      body: { label: "" },
    });
    expect(invalid.status).toBe(400);
    const invalidBody = await readJson<{ code: string; fields?: Record<string, string> }>(invalid);
    expect(invalidBody.code).toBe("validation_failed");
    expect(invalidBody.fields?.label).toBeDefined();

    const malformed = await callRoute(accounts.POST, "/api/v3/accounts", {
      method: "POST",
      headers: { ...baseHeaders(tokens.editor), "idempotency-key": "invalid-json-1" },
      rawBody: "{not json",
    });
    expect(malformed.status).toBe(400);
    expect(await readJson(malformed)).toMatchObject({ code: "bad_json" });
  });

  it("revokes sessions on password/role events and blocks brute force", async () => {
    const sessions = await revokeAllPlatformSessions(client, tokens.viewerId);
    expect(sessions).toBeGreaterThanOrEqual(1);
    const accounts = await import("@/app/api/v3/accounts/route");
    const revoked = await callRoute(accounts.GET, "/api/v3/accounts", {
      headers: baseHeaders(tokens.viewer),
    });
    expect(revoked.status).toBe(401);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(
        authenticatePlatformUser(client, {
          username: "editor",
          password: "wrong-password",
          ip: "10.0.0.99",
        }),
      ).rejects.toMatchObject({ code: "unauthorized" });
    }
    await expect(
      authenticatePlatformUser(client, {
        username: "editor",
        password: "a-long-editor-password",
        ip: "10.0.0.98",
      }),
    ).rejects.toMatchObject({ code: "rate_limited", status: 429 });
  });
});
