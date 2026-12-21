import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authenticatePlatformUser,
  createAccount,
  createManualTransaction,
  createPlatformUser,
  type SqlClient,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-setup-docs-"));

describe("v3 setup, bank, documents and inbox actions", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let token: string;
  let workspaceId: string;
  let transactionId: number;
  let documentId: number;

  const headers = (extra: Record<string, string> = {}) => ({
    "content-type": "application/json",
    "x-workspace-id": "1",
    cookie: `penny-user=${token}`,
    ...extra,
  });

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_setup_docs");
    client = testDb.owner;
    workspaceId = "1";
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await createPlatformUser(client, {
      name: "Owner",
      username: "owner",
      password: "a-long-owner-password",
      admin: true,
    });
    const login = await authenticatePlatformUser(client, {
      username: "owner",
      password: "a-long-owner-password",
      ip: "10.0.1.1",
      meta: { userAgent: "test" },
    });
    if (!("token" in login)) throw new Error("login failed");
    token = login.token;

    const account = await createAccount(client, workspaceId, {
      label: "Main",
      kind: "bank",
      currency: "ILS",
    });
    const tx = await createManualTransaction(client, workspaceId, {
      accountNumber: account.number,
      date: "2026-12-01",
      description: "Fee",
      amount: "12.50",
      kind: "expense",
    });
    transactionId = tx.id;

    const row = await client.get<{ id: string }>(
      `INSERT INTO document_inbox
         (workspace_id, file_name, original_name, mime, size, sha256, kind, status)
       VALUES ($1, 'statement.pdf', 'statement.pdf', 'application/pdf', 1024, 'sha-setup-docs-1',
               'statement', 'pending')
       RETURNING id::text AS id`,
      [workspaceId],
    );
    documentId = Number(row?.id);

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

  it("configures the AI provider with provider-specific options", async () => {
    const ai = await import("@/app/api/v3/setup/ai/route");

    const bad = await callRoute(ai.POST, "/api/v3/setup/ai", {
      method: "POST",
      headers: headers({ "idempotency-key": "ai-bad-1" }),
      body: { provider: "not-a-provider" },
    });
    expect(bad.status).toBe(400);

    const ollama = await callRoute(ai.POST, "/api/v3/setup/ai", {
      method: "POST",
      headers: headers({ "idempotency-key": "ai-ollama-1" }),
      body: {
        provider: "ollama",
        ollamaUrl: "http://localhost:11434",
        ollamaModel: "llama3.2:3b",
      },
    });
    expect(ollama.status).toBe(200);
    expect(await readJson(ollama)).toMatchObject({ success: true, provider: "ollama" });

    const compatible = await callRoute(ai.POST, "/api/v3/setup/ai", {
      method: "POST",
      headers: headers({ "idempotency-key": "ai-compatible-1" }),
      body: {
        provider: "openai_compatible",
        apiKey: "test-key",
        baseUrl: "https://llm.example.test/v1",
        model: "model-a",
        region: "eu",
      },
    });
    expect(compatible.status).toBe(200);
    const settings = await client.all<{ key: string; value: string }>(
      "SELECT key, value FROM settings WHERE key IN ('ai_provider','ai_generic_key_encrypted','ai_base_url','ai_model','ai_region')",
    );
    const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
    expect(map.ai_provider).toBe("openai_compatible");
    expect(map.ai_generic_key_encrypted).toMatch(/^[0-9a-f]+$/);
    expect(map.ai_base_url).toBe("https://llm.example.test/v1");
    expect(map.ai_model).toBe("model-a");
    expect(map.ai_region).toBe("eu");

    const invalidUrl = await callRoute(ai.POST, "/api/v3/setup/ai", {
      method: "POST",
      headers: headers({ "idempotency-key": "ai-bad-url-1" }),
      body: { provider: "openai_compatible", baseUrl: "not a url" },
    });
    expect(invalidUrl.status).toBe(400);

    const emptyKey = await callRoute(ai.POST, "/api/v3/setup/ai", {
      method: "POST",
      headers: headers({ "idempotency-key": "ai-empty-key-1" }),
      body: { provider: "openai", apiKey: "" },
    });
    expect(emptyKey.status).toBe(400);
  });

  it("stores bank credentials encrypted and is honest about the test endpoint", async () => {
    const bank = await import("@/app/api/v3/setup/bank/route");
    const bankTest = await import("@/app/api/v3/setup/bank/test/route");

    const missing = await callRoute(bank.POST, "/api/v3/setup/bank", {
      method: "POST",
      headers: headers({ "idempotency-key": "bank-missing-1" }),
      body: { provider: "wise", credentials: {} },
    });
    expect(missing.status).toBe(400);

    const created = await callRoute(bank.POST, "/api/v3/setup/bank", {
      method: "POST",
      headers: headers({ "idempotency-key": "bank-create-1" }),
      body: { provider: "wise", credentials: { apiToken: "token-123" }, label: "Wise home" },
    });
    expect(created.status).toBe(200);
    const createdBody = await readJson<{ success: boolean; credentialId: number }>(created);
    expect(createdBody.success).toBe(true);
    expect(createdBody.credentialId).toBeGreaterThan(0);

    const list = await callRoute(bank.GET, "/api/v3/setup/bank", { headers: headers() });
    expect(list.status).toBe(200);
    expect(await readJson(list)).toMatchObject({
      credentials: [{ id: createdBody.credentialId, provider: "wise", label: "Wise home" }],
    });

    const updated = await callRoute(bank.POST, "/api/v3/setup/bank", {
      method: "POST",
      headers: headers({ "idempotency-key": "bank-update-1" }),
      body: {
        credentialId: createdBody.credentialId,
        credentials: { apiToken: "token-456" },
        label: "Wise main",
      },
    });
    expect(updated.status).toBe(200);

    const pending = await callRoute(bankTest.POST, "/api/v3/setup/bank/test", {
      method: "POST",
      headers: headers({ "idempotency-key": "bank-test-1" }),
      body: { credentialId: createdBody.credentialId },
    });
    expect(pending.status).toBe(501);
    expect(await readJson(pending)).toMatchObject({
      success: false,
      code: "bank_test_unavailable",
      provider: "wise",
    });

    const audits = await client.all<{ action: string; before_json: unknown; after_json: unknown }>(
      "SELECT action, before_json, after_json FROM audit_log WHERE action LIKE 'credential.%' ORDER BY id",
    );
    expect(audits.map((a) => a.action)).toEqual(["credential.create", "credential.update"]);
    expect(JSON.stringify(audits[1])).not.toMatch(/credentials_encrypted|"iv"|"authTag"/);
  });

  it("handles inbox status, match, apply and approve/ignore with audit rows", async () => {
    const documents = await import("@/app/api/v3/documents/status/route");
    const match = await import("@/app/api/v3/documents/[id]/match/route");
    const apply = await import("@/app/api/v3/documents/[id]/apply/route");
    const inbox = await import("@/app/api/v3/inbox/[id]/route");

    const status = await callRoute(documents.GET, "/api/v3/documents/status", {
      headers: headers(),
    });
    expect(status.status).toBe(200);
    expect(await readJson(status)).toMatchObject({
      counts: [{ status: "pending", count: 1 }],
      pending: 1,
    });

    const matched = await callRoute(match.POST, `/api/v3/documents/${documentId}/match`, {
      method: "POST",
      headers: headers({ "idempotency-key": "doc-match-1" }),
      params: { id: String(documentId) },
      body: { transactionId },
    });
    expect(matched.status).toBe(200);
    expect(await readJson(matched)).toMatchObject({
      ok: true,
      document: { id: documentId, status: "pending" },
    });

    const approved = await callRoute(inbox.PATCH, `/api/v3/inbox/${documentId}`, {
      method: "PATCH",
      headers: headers({ "idempotency-key": "inbox-approve-1" }),
      params: { id: String(documentId) },
      body: { action: "approve" },
    });
    expect(approved.status).toBe(200);
    expect(await readJson(approved)).toMatchObject({ ok: true, status: "approved" });

    const ignored = await callRoute(inbox.PATCH, `/api/v3/inbox/${documentId}`, {
      method: "PATCH",
      headers: headers({ "idempotency-key": "inbox-ignore-1" }),
      params: { id: String(documentId) },
      body: { action: "ignore" },
    });
    expect(ignored.status).toBe(200);
    expect(await readJson(ignored)).toMatchObject({ ok: true, status: "rejected" });

    const applied = await callRoute(apply.POST, `/api/v3/documents/${documentId}/apply`, {
      method: "POST",
      headers: headers({ "idempotency-key": "doc-apply-1" }),
      params: { id: String(documentId) },
    });
    expect(applied.status).toBe(200);
    const appliedAgain = await callRoute(apply.POST, `/api/v3/documents/${documentId}/apply`, {
      method: "POST",
      headers: headers({ "idempotency-key": "doc-apply-2" }),
      params: { id: String(documentId) },
    });
    expect(appliedAgain.status).toBe(200);

    const stored = await client.get<{
      result_json: { matchedTransactionId?: number } | null;
      applied_at: string | null;
    }>(
      "SELECT result_json, applied_at::text AS applied_at FROM document_inbox WHERE workspace_id = $1 AND id = $2",
      [workspaceId, documentId],
    );
    expect(stored?.result_json?.matchedTransactionId).toBe(transactionId);
    expect(stored?.applied_at).not.toBeNull();

    const audits = await client.all<{ action: string }>(
      "SELECT action FROM audit_log WHERE entity_type = 'document_inbox' ORDER BY id",
    );
    expect(audits.map((a) => a.action)).toEqual([
      "documents.match",
      "documents.status",
      "documents.status",
      "documents.apply",
    ]);

    const invalidAction = await callRoute(inbox.PATCH, `/api/v3/inbox/${documentId}`, {
      method: "PATCH",
      headers: headers({ "idempotency-key": "inbox-bad-1" }),
      params: { id: String(documentId) },
      body: { action: "delete" },
    });
    expect(invalidAction.status).toBe(400);
  });
});
