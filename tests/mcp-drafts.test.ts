import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createAccount,
  createManualTransaction,
  mcpWriteEnabled,
  setMcpWriteEnabled,
  type SqlClient,
} from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { createDraft, decideDraft, getDraft, listDrafts, applyDraft } from "@/server/mcp/drafts";
import {
  MCP_WRITE_TOOLS,
  isMcpWriteTool,
  mcpWriteConsentText,
  validateMcpWrite,
} from "@/server/lib/mcp-write-contract";

let testDb: TestDatabase;
let client: SqlClient;
let workspaceId = 1;
let accountNumber = "";
let counter = 0;
let flagWorkspaceId = 1;

async function seedTransaction(): Promise<number> {
  const tx = await createManualTransaction(client, String(workspaceId), {
    accountNumber,
    kind: "expense",
    date: "2026-12-01",
    amount: "12",
    description: "Coffee",
  });
  return tx.id;
}

async function seedCategory(): Promise<number> {
  const existing = await client.get<{ id: string }>(
    "SELECT id::text AS id FROM categories WHERE workspace_id = $1 AND kind = 'expense' ORDER BY id LIMIT 1",
    [workspaceId],
  );
  if (existing) return Number(existing.id);
  const row = await client.get<{ id: string }>(
    "INSERT INTO categories (workspace_id, name, kind, color) VALUES ($1, 'Food', 'expense', '#112233') RETURNING id::text AS id",
    [workspaceId],
  );
  return Number(row!.id);
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_mcp_drafts_unit");
  client = testDb.owner;
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const row = await client.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('MCP flag', 'mcp-flag') RETURNING id::text AS id",
  );
  flagWorkspaceId = Number(row!.id);
});

beforeEach(async () => {
  counter += 1;
  const row = await client.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id",
    [`MCP test ${counter}`, `mcp-test-${counter}`],
  );
  workspaceId = Number(row!.id);
  const account = await createAccount(client, String(workspaceId), {
    label: "Main",
    kind: "bank",
    currency: "ILS",
  });
  accountNumber = account.number;
  await client.query("DELETE FROM settings WHERE key = 'mcp_write'");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("MCP write flag", () => {
  it("is off by default and exposes no write tool", async () => {
    const id = String(flagWorkspaceId);
    expect(await mcpWriteEnabled(client, id)).toBe(false);
    expect(MCP_WRITE_TOOLS).toHaveLength(5);
    await setMcpWriteEnabled(client, id, true);
    expect(await mcpWriteEnabled(client, id)).toBe(true);
    expect(MCP_WRITE_TOOLS).toHaveLength(5);
    await setMcpWriteEnabled(client, id, false);
    expect(await mcpWriteEnabled(client, id)).toBe(false);
  });

  it("validates every write tool and names the scope in its consent", () => {
    expect(isMcpWriteTool("penny_add_tag")).toBe(true);
    expect(isMcpWriteTool("penny_delete_transaction")).toBe(false);
    expect(validateMcpWrite("penny_set_category", { transactionId: 1, categoryId: 2 })).toBeNull();
    expect(validateMcpWrite("penny_set_category", { transactionId: 0 })).toContain("transactionId");
    expect(validateMcpWrite("penny_set_category", { transactionId: 1 })).toContain("categoryId");
    expect(validateMcpWrite("penny_add_transaction", {})).toContain("date");
    expect(
      validateMcpWrite("penny_add_transaction", {
        date: "2026-12-01",
        amount: 0,
        description: "x",
        accountId: 1,
      }),
    ).toContain("amount");
    expect(
      validateMcpWrite("penny_add_transaction", {
        date: "2026-12-01",
        amount: 1,
        description: "",
        accountId: 1,
      }),
    ).toContain("description");
    expect(
      validateMcpWrite("penny_add_transaction", {
        date: "2026-12-01",
        amount: 1,
        description: "x",
      }),
    ).toContain("accountId");
    expect(
      validateMcpWrite("penny_add_transaction", {
        date: "2026-12-01",
        amount: 1,
        description: "x",
        accountId: 1,
        kind: "transfer",
      }),
    ).toContain("kind");
    expect(
      validateMcpWrite("penny_add_transaction", {
        date: "2026-12-01",
        amount: 1,
        description: "x",
        accountId: 1,
        kind: "income",
      }),
    ).toBeNull();
    expect(
      validateMcpWrite("penny_create_rule", { field: "x", value: "v", categoryId: 1 }),
    ).toContain("field");
    expect(validateMcpWrite("penny_create_rule", { field: "merchant", categoryId: 1 })).toContain(
      "value",
    );
    expect(validateMcpWrite("penny_create_rule", { field: "merchant", value: "v" })).toContain(
      "categoryId",
    );
    expect(
      validateMcpWrite("penny_create_rule", { field: "account", value: "v", categoryId: 1 }),
    ).toBeNull();
    expect(validateMcpWrite("penny_add_note", { transactionId: 1 })).toContain("note");
    expect(validateMcpWrite("penny_add_note", { transactionId: 1, note: "ok" })).toBeNull();
    expect(validateMcpWrite("penny_add_tag", { transactionId: 1 })).toContain("tags");
    expect(validateMcpWrite("penny_add_tag", { transactionId: 1, tags: [""] })).toContain(
      "every tag",
    );
    expect(validateMcpWrite("penny_add_tag", { transactionId: 1, tags: ["a"] })).toBeNull();
    expect(
      validateMcpWrite("penny_set_category", { transactionId: "1e20", categoryId: 1 }),
    ).toContain("transactionId");
    expect(
      validateMcpWrite("penny_add_tag", {
        transactionId: 1,
        tags: Array.from({ length: 21 }, (_, index) => `t${index}`),
      }),
    ).toContain("tags");
    expect(
      validateMcpWrite("penny_add_tag", { transactionId: 1, tags: ["x".repeat(41)] }),
    ).toContain("every tag");
    expect(
      validateMcpWrite("penny_add_note", { transactionId: 1, note: "x".repeat(2001) }),
    ).toContain("too long");
    expect(
      validateMcpWrite("penny_create_rule", { field: "merchant", value: "Cafe", categoryId: 2 }),
    ).toBeNull();
    expect(mcpWriteConsentText()).toContain("approve");
    expect(mcpWriteConsentText()).toContain("no delete");
  });

  it("rejects impossible dates, boolean ids/amounts and empty-string numbers", () => {
    expect(
      validateMcpWrite("penny_add_transaction", {
        date: "2026-02-30",
        amount: -10,
        description: "Coffee",
        accountId: 1,
      }),
    ).toContain("date");
    expect(
      validateMcpWrite("penny_add_transaction", {
        date: "2026-12-08",
        amount: true,
        description: "Coffee",
        accountId: 1,
      }),
    ).toContain("amount");
    expect(
      validateMcpWrite("penny_add_transaction", {
        date: "2026-12-08",
        amount: -10,
        description: "Coffee",
        accountId: "",
      }),
    ).toContain("accountId");
    expect(
      validateMcpWrite("penny_set_category", { transactionId: true, categoryId: 1 }),
    ).toContain("transactionId");
    expect(
      validateMcpWrite("penny_set_category", { transactionId: 1, categoryId: "  " }),
    ).toContain("categoryId");
  });
});

describe("MCP drafts", () => {
  it("creates a pending draft and writes nothing until it is approved", async () => {
    const draft = await createDraft(workspaceId, "penny_add_tag", {
      transactionId: 1,
      tags: ["coffee"],
    });
    expect(draft.status).toBe("pending");
    expect((await getDraft(workspaceId, draft.id))?.status).toBe("pending");
    expect(await listDrafts(workspaceId, "pending")).toHaveLength(1);
    expect(await listDrafts(workspaceId)).toHaveLength(1);
    expect(await getDraft(workspaceId, 999)).toBeNull();
    expect(await listDrafts(workspaceId, "rejected")).toEqual([]);
    // Approving alone is not applying.
    const approved = await decideDraft(workspaceId, draft.id, "approved", "local");
    expect(approved?.status).toBe("approved");
    const count = await client.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM transaction_tags WHERE workspace_id = $1",
      [workspaceId],
    );
    expect(count?.n).toBe("0");
  });

  it("applies an approved tag draft and writes one audit row", async () => {
    const transactionId = await seedTransaction();
    const draft = await createDraft(workspaceId, "penny_add_tag", {
      transactionId,
      tags: ["coffee"],
    });
    await decideDraft(workspaceId, draft.id, "approved", "local");
    const applied = await applyDraft(workspaceId, draft.id);
    if (!applied.ok) throw new Error(applied.error);
    expect(applied.draft.appliedAt).toBeTruthy();
    const tags = await client.all<{ tag: string }>(
      "SELECT tag FROM transaction_tags WHERE transaction_id = $1",
      [transactionId],
    );
    expect(tags).toEqual([{ tag: "coffee" }]);
    const audit = await client.all<{ actor: string; action: string }>(
      "SELECT actor, action FROM audit_log WHERE workspace_id = $1 AND entity_type = 'mcp_drafts'",
      [workspaceId],
    );
    expect(audit).toContainEqual({ actor: "mcp", action: "mcp.penny_add_tag" });
    expect(await applyDraft(workspaceId, draft.id)).toEqual({
      ok: false,
      error: "draft was already applied",
    });
  });

  it("refuses to apply a pending or rejected draft", async () => {
    const draft = await createDraft(workspaceId, "penny_add_tag", {
      transactionId: 1,
      tags: ["x"],
    });
    expect(await applyDraft(workspaceId, draft.id)).toEqual({
      ok: false,
      error: "draft is not approved",
    });
    await decideDraft(workspaceId, draft.id, "rejected", "local");
    expect((await applyDraft(workspaceId, draft.id)).ok).toBe(false);
    expect(await decideDraft(workspaceId, draft.id, "approved", "local")).toBeNull();
  });

  it("applies a category draft and a manual transaction draft", async () => {
    const transactionId = await seedTransaction();
    const categoryId = await seedCategory();
    const setCategory = await createDraft(workspaceId, "penny_set_category", {
      transactionId,
      categoryId,
    });
    await decideDraft(workspaceId, setCategory.id, "approved", "local");
    expect((await applyDraft(workspaceId, setCategory.id)).ok).toBe(true);
    const row = await client.get<{ category_id: string | null }>(
      "SELECT category_id::text AS category_id FROM transactions WHERE id = $1",
      [transactionId],
    );
    expect(Number(row?.category_id)).toBe(categoryId);

    const add = await createDraft(workspaceId, "penny_add_transaction", {
      date: "2026-12-02",
      amount: 40,
      description: "Cash lunch",
      kind: "expense",
    });
    await decideDraft(workspaceId, add.id, "approved", "local");
    const applied = await applyDraft(workspaceId, add.id);
    if (!applied.ok) throw new Error(applied.error);
    const manual = await client.get<{ description: string; charged_amount: string }>(
      "SELECT description, charged_amount::text AS charged_amount FROM transactions WHERE description = $1",
      ["Cash lunch"],
    );
    expect(manual?.description).toBe("Cash lunch");
    expect(Number(manual?.charged_amount)).toBe(-40);
  });

  it("applies a note draft and a rule draft", async () => {
    const transactionId = await seedTransaction();
    const categoryId = await seedCategory();
    const note = await createDraft(workspaceId, "penny_add_note", {
      transactionId,
      note: "Split with Dana",
    });
    await decideDraft(workspaceId, note.id, "approved", "local");
    expect((await applyDraft(workspaceId, note.id)).ok).toBe(true);
    const memo = await client.get<{ memo: string | null }>(
      "SELECT memo FROM transactions WHERE id = $1",
      [transactionId],
    );
    expect(memo?.memo).toBe("Split with Dana");

    const rule = await createDraft(workspaceId, "penny_create_rule", {
      field: "merchant",
      value: "Cafe",
      categoryId,
    });
    await decideDraft(workspaceId, rule.id, "approved", "local");
    expect((await applyDraft(workspaceId, rule.id)).ok).toBe(true);
    const saved = await client.get<{ field: string; op: string; value: string }>(
      "SELECT field, op, value FROM rules WHERE workspace_id = $1",
      [workspaceId],
    );
    expect(saved).toEqual({ field: "merchant", op: "contains", value: "Cafe" });
  });

  it("reports a missing target without applying anything", async () => {
    const draft = await createDraft(workspaceId, "penny_set_category", {
      transactionId: 999,
      categoryId: 1,
    });
    await decideDraft(workspaceId, draft.id, "approved", "local");
    const applied = await applyDraft(workspaceId, draft.id);
    expect(applied).toEqual({ ok: false, error: "transaction not found" });
  });
});
