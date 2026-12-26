import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addWorkspaceMember,
  applyMcpDraft,
  authenticatePlatformUser,
  createAccount,
  createManualTransaction,
  createMcpDraft,
  createPlatformUser,
  decideMcpDraft,
  getMcpDraft,
  listMcpDrafts,
  mcpWriteEnabled,
  setMcpWriteEnabled,
  type SqlClient,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

describe("v3 MCP drafts in PostgreSQL", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let token: string;
  let viewerToken: string;
  let transactionId: number;
  let categoryId: number;
  let accountNumber: string;

  const headers = (extra: Record<string, string> = {}) => ({
    "content-type": "application/json",
    "x-workspace-id": "1",
    cookie: `penny-user=${token}`,
    ...extra,
  });

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_mcp_drafts");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other')");
    await createPlatformUser(client, {
      name: "Owner",
      username: "owner",
      password: "a-long-owner-password",
      admin: true,
    });
    const login = await authenticatePlatformUser(client, {
      username: "owner",
      password: "a-long-owner-password",
      ip: "10.0.2.1",
      meta: { userAgent: "test" },
    });
    if (!("token" in login)) throw new Error("login failed");
    token = login.token;

    const viewerId = await createPlatformUser(client, {
      name: "Viewer",
      username: "viewer",
      password: "a-long-viewer-password",
    });
    await addWorkspaceMember(client, viewerId, 1, "viewer");
    const viewerLogin = await authenticatePlatformUser(client, {
      username: "viewer",
      password: "a-long-viewer-password",
      ip: "10.0.2.2",
      meta: { userAgent: "test" },
    });
    if (!("token" in viewerLogin)) throw new Error("viewer login failed");
    viewerToken = viewerLogin.token;

    const category = await client.get<{ id: string }>(
      `INSERT INTO categories (workspace_id, name, color, kind)
       VALUES (1, 'Food', '#112233', 'expense') RETURNING id::text AS id`,
      [],
    );
    categoryId = Number(category?.id);
    const account = await createAccount(client, "1", {
      label: "Main",
      kind: "bank",
      currency: "ILS",
    });
    accountNumber = account.number;
    const tx = await createManualTransaction(client, "1", {
      accountNumber,
      date: "2026-12-01",
      description: "Coffee",
      amount: "12",
      kind: "expense",
    });
    transactionId = tx.id;

    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterAll(async () => {
    delete process.env.PENNY_DATABASE_URL;
    delete process.env.PENNY_V3;
    await closeV3Databases();
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("keeps the flag off by default and refuses drafts while it is off", async () => {
    expect(await mcpWriteEnabled(client, "1")).toBe(false);
    const route = await import("@/app/api/v3/mcp/drafts/route");
    const before = await readJson<{ enabled: boolean; tools: string[]; drafts: unknown[] }>(
      await callRoute(route.GET, "/api/v3/mcp/drafts", { headers: headers() }),
    );
    expect(before.enabled).toBe(false);
    expect(before.tools).toHaveLength(5);
    expect(before.drafts).toEqual([]);
    const refused = await callRoute(route.POST, "/api/v3/mcp/drafts", {
      method: "POST",
      headers: headers(),
      body: { tool: "penny_add_note", args: { transactionId, note: "nope" } },
    });
    expect(refused.status).toBe(403);
  });

  it("records a draft and applies it only after approval, with one mcp audit row", async () => {
    await setMcpWriteEnabled(client, "1", true);
    expect(await mcpWriteEnabled(client, "1")).toBe(true);
    const route = await import("@/app/api/v3/mcp/drafts/route");
    const detail = await import("@/app/api/v3/mcp/drafts/[id]/route");

    const created = await callRoute(route.POST, "/api/v3/mcp/drafts", {
      method: "POST",
      headers: headers(),
      body: { tool: "penny_add_tag", args: { transactionId, tags: ["coffee"] } },
    });
    expect(created.status).toBe(201);
    const { draft } = await readJson<{ draft: { id: number; status: string } }>(created);
    expect(draft.status).toBe("pending");
    const noTags = await client.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM transaction_tags WHERE transaction_id = $1",
      [transactionId],
    );
    expect(noTags?.n).toBe("0");

    const applied = await callRoute(detail.PATCH, `/api/v3/mcp/drafts/${draft.id}`, {
      method: "PATCH",
      headers: headers(),
      params: { id: String(draft.id) },
      body: { action: "approve", by: "tester" },
    });
    expect(applied.status).toBe(200);
    const result = await readJson<{ applied: boolean; draft: { appliedAt: string } }>(applied);
    expect(result.applied).toBe(true);
    expect(result.draft.appliedAt).toBeTruthy();
    const tags = await client.all<{ tag: string }>(
      "SELECT tag FROM transaction_tags WHERE transaction_id = $1",
      [transactionId],
    );
    expect(tags.map((row) => row.tag)).toEqual(["coffee"]);
    const audit = await client.get<{ actor: string; action: string }>(
      "SELECT actor, action FROM audit_log WHERE entity_type = 'mcp_drafts' AND entity_id = $1 ORDER BY id DESC LIMIT 1",
      [String(draft.id)],
    );
    expect(audit).toEqual({ actor: "mcp", action: "mcp.penny_add_tag" });

    const again = await callRoute(detail.PATCH, `/api/v3/mcp/drafts/${draft.id}`, {
      method: "PATCH",
      headers: headers(),
      params: { id: String(draft.id) },
      body: { action: "approve" },
    });
    expect(again.status).toBe(409);
  });

  it("applies category, note, rule and manual transaction drafts through the repository", async () => {
    const setCategory = await createMcpDraft(client, "1", "penny_set_category", {
      transactionId,
      categoryId,
    });
    expect((await listMcpDrafts(client, "1", "pending")).length).toBeGreaterThan(0);
    expect(await decideMcpDraft(client, "1", setCategory.id, "approved", "local")).not.toBeNull();
    const cat = await applyMcpDraft(client, "1", setCategory.id);
    if (!cat.ok) throw new Error(cat.error);
    const row = await client.get<{ category_id: string }>(
      "SELECT category_id::text AS category_id FROM transactions WHERE id = $1",
      [transactionId],
    );
    expect(Number(row?.category_id)).toBe(categoryId);

    const note = await createMcpDraft(client, "1", "penny_add_note", {
      transactionId,
      note: "Split with Dana",
    });
    await decideMcpDraft(client, "1", note.id, "approved", "local");
    expect((await applyMcpDraft(client, "1", note.id)).ok).toBe(true);
    const memo = await client.get<{ memo: string }>("SELECT memo FROM transactions WHERE id = $1", [
      transactionId,
    ]);
    expect(memo?.memo).toBe("Split with Dana");

    const rule = await createMcpDraft(client, "1", "penny_create_rule", {
      field: "merchant",
      value: "Cafe",
      categoryId,
    });
    await decideMcpDraft(client, "1", rule.id, "approved", "local");
    expect((await applyMcpDraft(client, "1", rule.id)).ok).toBe(true);
    const saved = await client.get<{ field: string; op: string; value: string }>(
      "SELECT field, op, value FROM rules WHERE workspace_id = 1",
    );
    expect(saved).toEqual({ field: "merchant", op: "contains", value: "Cafe" });

    const add = await createMcpDraft(client, "1", "penny_add_transaction", {
      date: "2026-12-02",
      amount: 40,
      description: "Cash lunch",
      kind: "expense",
    });
    await decideMcpDraft(client, "1", add.id, "approved", "local");
    expect((await applyMcpDraft(client, "1", add.id)).ok).toBe(true);
    const manual = await client.get<{ charged_amount: string }>(
      "SELECT charged_amount::text AS charged_amount FROM transactions WHERE description = 'Cash lunch'",
    );
    expect(Number(manual?.charged_amount)).toBe(-40);
  });

  it("refuses to apply a pending or rejected draft and isolates workspaces", async () => {
    const pending = await createMcpDraft(client, "1", "penny_add_note", {
      transactionId,
      note: "later",
    });
    expect(await applyMcpDraft(client, "1", pending.id)).toEqual({
      ok: false,
      error: "draft is not approved",
    });
    await decideMcpDraft(client, "1", pending.id, "rejected", "local");
    expect((await applyMcpDraft(client, "1", pending.id)).ok).toBe(false);
    expect(await decideMcpDraft(client, "1", pending.id, "approved", "local")).toBeNull();
    expect(await getMcpDraft(client, "2", pending.id)).toBeNull();
    expect(await listMcpDrafts(client, "2")).toEqual([]);
  });

  it("lets viewers read drafts but refuses creation, approval and another workspace", async () => {
    await setMcpWriteEnabled(client, "1", true);
    const route = await import("@/app/api/v3/mcp/drafts/route");
    const detail = await import("@/app/api/v3/mcp/drafts/[id]/route");
    const viewerHeaders = {
      "content-type": "application/json",
      "x-workspace-id": "1",
      cookie: `penny-user=${viewerToken}`,
    };
    const listed = await callRoute(route.GET, "/api/v3/mcp/drafts", { headers: viewerHeaders });
    expect(listed.status).toBe(200);
    const create = await callRoute(route.POST, "/api/v3/mcp/drafts", {
      method: "POST",
      headers: viewerHeaders,
      body: { tool: "penny_add_note", args: { transactionId, note: "viewer draft" } },
    });
    expect(create.status).toBe(403);

    const ownerDraft = await createMcpDraft(client, "1", "penny_add_note", {
      transactionId,
      note: "owner draft",
    });
    const approve = await callRoute(detail.PATCH, `/api/v3/mcp/drafts/${ownerDraft.id}`, {
      method: "PATCH",
      headers: viewerHeaders,
      params: { id: String(ownerDraft.id) },
      body: { action: "approve" },
    });
    expect(approve.status).toBe(403);

    const crossWorkspace = await callRoute(route.GET, "/api/v3/mcp/drafts", {
      headers: { ...viewerHeaders, "x-workspace-id": "2" },
    });
    expect(crossWorkspace.status).toBe(403);
  });

  it("serves the legacy /api/mcp/drafts path from PostgreSQL in the v3 runtime", async () => {
    process.env.PENNY_V3 = "1";
    const countBefore = await client.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM mcp_drafts WHERE workspace_id = 1",
    );
    const legacy = await import("@/app/api/mcp/drafts/route");
    const legacyDetail = await import("@/app/api/mcp/drafts/[id]/route");
    const listed = await readJson<{ enabled: boolean; drafts: unknown[] }>(
      await callRoute(legacy.GET, "/api/mcp/drafts", { headers: headers() }),
    );
    expect(listed.enabled).toBe(true);
    expect(Array.isArray(listed.drafts)).toBe(true);

    const created = await callRoute(legacy.POST, "/api/mcp/drafts", {
      method: "POST",
      headers: headers(),
      body: { tool: "penny_add_tag", args: { transactionId, tags: ["v3-only"] } },
    });
    expect(created.status).toBe(201);
    const { draft } = await readJson<{ draft: { id: number } }>(created);
    const approved = await callRoute(legacyDetail.PATCH as never, `/api/mcp/drafts/${draft.id}`, {
      method: "PATCH",
      headers: headers(),
      params: { id: String(draft.id) },
      body: { action: "approve" },
    });
    expect(approved.status).toBe(200);
    const countAfter = await client.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM mcp_drafts WHERE workspace_id = 1",
    );
    expect(Number(countAfter?.n)).toBe(Number(countBefore?.n) + 1);
    const saved = await client.get<{ status: string; applied_at: string | null }>(
      "SELECT status, applied_at FROM mcp_drafts WHERE workspace_id = 1 AND id = $1",
      [draft.id],
    );
    expect(saved?.status).toBe("approved");
    expect(saved?.applied_at).not.toBeNull();
  });
});
