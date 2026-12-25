import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addWorkspaceMember,
  authenticatePlatformUser,
  createPlatformUser,
  listWorkspaceAudit,
  type SqlClient,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

describe("workspace audit history", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let adminToken: string;
  let editorToken: string;
  const ids: Record<string, number> = {};

  const headers = (token: string, workspaceId = "1") => ({
    "content-type": "application/json",
    "x-workspace-id": workspaceId,
    cookie: `penny-user=${token}`,
  });

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_audit_view");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other')");

    await createPlatformUser(client, {
      name: "Owner",
      username: "owner",
      password: "a-long-owner-password",
      admin: true,
    });
    const editorId = await createPlatformUser(client, {
      name: "Editor",
      username: "editor",
      password: "a-long-editor-password",
    });
    await addWorkspaceMember(client, editorId, 1, "editor");
    const adminLogin = await authenticatePlatformUser(client, {
      username: "owner",
      password: "a-long-owner-password",
      ip: "10.0.4.1",
      meta: { userAgent: "test" },
    });
    const editorLogin = await authenticatePlatformUser(client, {
      username: "editor",
      password: "a-long-editor-password",
      ip: "10.0.4.2",
      meta: { userAgent: "test" },
    });
    if (!("token" in adminLogin) || !("token" in editorLogin)) throw new Error("login failed");
    adminToken = adminLogin.token;
    editorToken = editorLogin.token;

    const rows: Array<[string, string, string, string | null, unknown, unknown]> = [
      ["mcp", "mcp.draft.create", "mcp_drafts", "7", null, { tool: "penny_add_note" }],
      ["data", "data.export_bundle", "export_jobs", "3", { status: "running" }, { status: "done" }],
      ["pip", "pip.tool_call.create", "pip_tool_calls", "11", null, { name: "spending.summary" }],
      [
        "setting",
        "settings.update",
        "workspace_settings",
        "1",
        { currency: "ILS" },
        { currency: "USD" },
      ],
    ];
    for (const [actor, action, entityType, entityId, before, after] of rows) {
      const inserted = await client.get<{ id: string }>(
        `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
         VALUES (1, $1, $2, $3, $4, $5::jsonb, $6::jsonb) RETURNING id::text AS id`,
        [
          actor,
          action,
          entityType,
          entityId,
          before === null ? null : JSON.stringify(before),
          JSON.stringify(after),
        ],
      );
      ids[action] = Number(inserted?.id);
    }
    await client.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id)
       VALUES (2, 'other', 'other.action', 'thing', '1')`,
    );

    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterAll(async () => {
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("lists a workspace's actions newest first with a before cursor", async () => {
    const first = await listWorkspaceAudit(client, "1", { limit: 2 });
    expect(first.entries).toHaveLength(2);
    expect(first.entries.map((entry) => entry.action)).toEqual([
      "settings.update",
      "pip.tool_call.create",
    ]);
    expect(first.entries[0]).toMatchObject({
      id: ids["settings.update"],
      actor: "setting",
      entityType: "workspace_settings",
      entityId: "1",
      before: { currency: "ILS" },
      after: { currency: "USD" },
    });
    expect(first.entries[0]?.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(first.nextBefore).toBe(ids["pip.tool_call.create"]);

    const second = await listWorkspaceAudit(client, "1", {
      limit: 2,
      before: first.nextBefore ?? undefined,
    });
    expect(second.entries.map((entry) => entry.action)).toEqual([
      "data.export_bundle",
      "mcp.draft.create",
    ]);
    expect(second.nextBefore).toBeNull();
    expect(second.entries[0]).toMatchObject({
      before: { status: "running" },
      after: { status: "done" },
    });
  });

  it("filters by action prefix and keeps workspaces apart", async () => {
    const mcp = await listWorkspaceAudit(client, "1", { actionPrefix: "mcp" });
    expect(mcp.entries.map((entry) => entry.action)).toEqual(["mcp.draft.create"]);
    const data = await listWorkspaceAudit(client, "1", { actionPrefix: "data." });
    expect(data.entries.map((entry) => entry.action)).toEqual(["data.export_bundle"]);
    const other = await listWorkspaceAudit(client, "2");
    expect(other.entries.map((entry) => entry.action)).toEqual(["other.action"]);
    const none = await listWorkspaceAudit(client, "1", { actionPrefix: "nope" });
    expect(none.entries).toEqual([]);
    expect(none.nextBefore).toBeNull();
    await expect(listWorkspaceAudit(client, "1", { actionPrefix: "%" })).rejects.toMatchObject({
      status: 400,
    });
  });

  it("serves the admin-only route with validated query parameters", async () => {
    const route = await import("@/app/api/v3/audit/route");

    const listed = await callRoute(route.GET, "/api/v3/audit?limit=2", {
      headers: headers(adminToken),
    });
    expect(listed.status).toBe(200);
    const page = await readJson<{
      entries: Array<{ action: string }>;
      nextBefore: number | null;
    }>(listed);
    expect(page.entries.map((entry) => entry.action)).toEqual([
      "settings.update",
      "pip.tool_call.create",
    ]);
    expect(page.nextBefore).toBe(ids["pip.tool_call.create"]);

    const filtered = await callRoute(route.GET, "/api/v3/audit?action=mcp", {
      headers: headers(adminToken),
    });
    expect(
      (await readJson<{ entries: Array<{ action: string }> }>(filtered)).entries.map(
        (entry) => entry.action,
      ),
    ).toEqual(["mcp.draft.create"]);

    const editor = await callRoute(route.GET, "/api/v3/audit", {
      headers: headers(editorToken),
    });
    expect(editor.status).toBe(403);

    for (const query of [
      "limit=0",
      "limit=101",
      "limit=x",
      "limit=0x10",
      "limit=1e1",
      "before=0",
      "before=x",
      "action=%25",
    ]) {
      const bad = await callRoute(route.GET, `/api/v3/audit?${query}`, {
        headers: headers(adminToken),
      });
      expect(bad.status, query).toBe(400);
    }
  });
});
