import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace } from "@/server/db/queries/workspaces";
import { createManualTransaction } from "@/server/db/queries/manual-transactions";
import { createDraft, decideDraft, getDraft, listDrafts, applyDraft } from "@/server/mcp/drafts";
import {
  isMcpWriteTool,
  mcpWriteConsentText,
  mcpWriteEnabled,
  mcpWriteTools,
  setMcpWriteEnabled,
  validateMcpWrite,
} from "@/server/lib/mcp-write";

let workspaceId = 1;

function seedTransaction(db: Database.Database): number {
  return createManualTransaction(
    db,
    workspaceId,
    { kind: "expense", date: "2026-12-01", amount: 12, description: "Coffee" },
    [],
  );
}

function seedCategory(db: Database.Database): number {
  // A new workspace ships with seeded expense categories; reuse the first expense one.
  const existing = db
    .prepare(
      "SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' ORDER BY id LIMIT 1",
    )
    .get(workspaceId) as { id: number } | undefined;
  if (existing) return existing.id;
  db.prepare(
    "INSERT INTO categories (workspace_id, name, kind, color) VALUES (?, 'Food', 'expense', '#112233')",
  ).run(workspaceId);
  return Number(
    (db.prepare("SELECT id FROM categories ORDER BY id DESC LIMIT 1").get() as { id: number }).id,
  );
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  workspaceId = createWorkspace("MCP test").id;
});

afterEach(() => holder.db.close());

describe("MCP write flag", () => {
  it("is off by default and exposes no write tool", () => {
    expect(mcpWriteEnabled()).toBe(false);
    expect(mcpWriteTools()).toEqual([]);
    setMcpWriteEnabled(true);
    expect(mcpWriteEnabled()).toBe(true);
    expect(mcpWriteTools().length).toBe(5);
    setMcpWriteEnabled(false);
    expect(mcpWriteEnabled()).toBe(false);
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
  it("creates a pending draft and writes nothing until it is approved", () => {
    const draft = createDraft(workspaceId, "penny_add_tag", { transactionId: 1, tags: ["coffee"] });
    expect(draft.status).toBe("pending");
    expect(getDraft(workspaceId, draft.id)?.status).toBe("pending");
    expect(listDrafts(workspaceId, "pending")).toHaveLength(1);
    expect(listDrafts(workspaceId)).toHaveLength(1);
    expect(getDraft(workspaceId, 999)).toBeNull();
    expect(listDrafts(workspaceId, "rejected")).toEqual([]);
    // Approving alone is not applying.
    const approved = decideDraft(workspaceId, draft.id, "approved", "local");
    expect(approved?.status).toBe("approved");
    expect(holder.db.prepare("SELECT COUNT(*) AS n FROM transaction_tags").get()).toEqual({ n: 0 });
  });

  it("applies an approved tag draft and writes one audit row", () => {
    const transactionId = seedTransaction(holder.db);
    const draft = createDraft(workspaceId, "penny_add_tag", {
      transactionId,
      tags: ["coffee"],
    });
    decideDraft(workspaceId, draft.id, "approved", "local");
    const applied = applyDraft(workspaceId, draft.id);
    if (!applied.ok) throw new Error(applied.error);
    expect(applied.draft.appliedAt).toBeTruthy();
    expect(
      holder.db
        .prepare("SELECT tag FROM transaction_tags WHERE transaction_id = ?")
        .all(transactionId),
    ).toEqual([{ tag: "coffee" }]);
    const audit = holder.db
      .prepare("SELECT actor, action FROM audit_log WHERE entity_type = 'mcp_drafts'")
      .all();
    expect(audit).toContainEqual({ actor: "mcp", action: "mcp.penny_add_tag" });
    expect(applyDraft(workspaceId, draft.id)).toEqual({
      ok: false,
      error: "draft was already applied",
    });
  });

  it("refuses to apply a pending or rejected draft", () => {
    const draft = createDraft(workspaceId, "penny_add_tag", { transactionId: 1, tags: ["x"] });
    expect(applyDraft(workspaceId, draft.id)).toEqual({
      ok: false,
      error: "draft is not approved",
    });
    decideDraft(workspaceId, draft.id, "rejected", "local");
    expect(applyDraft(workspaceId, draft.id).ok).toBe(false);
    expect(decideDraft(workspaceId, draft.id, "approved", "local")).toBeNull();
  });

  it("applies a category draft and a manual transaction draft", () => {
    const transactionId = seedTransaction(holder.db);
    const categoryId = seedCategory(holder.db);
    const setCategory = createDraft(workspaceId, "penny_set_category", {
      transactionId,
      categoryId,
    });
    decideDraft(workspaceId, setCategory.id, "approved", "local");
    expect(applyDraft(workspaceId, setCategory.id).ok).toBe(true);
    expect(
      holder.db.prepare("SELECT category_id FROM transactions WHERE id = ?").get(transactionId),
    ).toEqual({ category_id: categoryId });

    const add = createDraft(workspaceId, "penny_add_transaction", {
      date: "2026-12-02",
      amount: 40,
      description: "Cash lunch",
      kind: "expense",
    });
    decideDraft(workspaceId, add.id, "approved", "local");
    const applied = applyDraft(workspaceId, add.id);
    if (!applied.ok) throw new Error(applied.error);
    expect(
      holder.db
        .prepare("SELECT description, charged_amount FROM transactions WHERE description = ?")
        .get("Cash lunch"),
    ).toEqual({ description: "Cash lunch", charged_amount: -40 });
  });

  it("applies a note draft and a rule draft", () => {
    const transactionId = seedTransaction(holder.db);
    const categoryId = seedCategory(holder.db);
    const note = createDraft(workspaceId, "penny_add_note", {
      transactionId,
      note: "Split with Dana",
    });
    decideDraft(workspaceId, note.id, "approved", "local");
    expect(applyDraft(workspaceId, note.id).ok).toBe(true);
    expect(
      holder.db.prepare("SELECT memo FROM transactions WHERE id = ?").get(transactionId),
    ).toEqual({ memo: "Split with Dana" });

    const rule = createDraft(workspaceId, "penny_create_rule", {
      field: "merchant",
      value: "Cafe",
      categoryId,
    });
    decideDraft(workspaceId, rule.id, "approved", "local");
    expect(applyDraft(workspaceId, rule.id).ok).toBe(true);
    expect(holder.db.prepare("SELECT field, op, value FROM rules").get()).toEqual({
      field: "merchant",
      op: "contains",
      value: "Cafe",
    });
  });

  it("reports a missing target without applying anything", () => {
    const draft = createDraft(workspaceId, "penny_set_category", {
      transactionId: 999,
      categoryId: 1,
    });
    decideDraft(workspaceId, draft.id, "approved", "local");
    const applied = applyDraft(workspaceId, draft.id);
    expect(applied).toEqual({ ok: false, error: "transaction not found" });
  });
});
