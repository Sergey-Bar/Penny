import { describe, it, expect, beforeAll } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";

type Q = typeof import("@/server/db/queries/rules");
let q: Q;
let db: ReturnType<typeof import("@/server/db/index").getDb>;
let ws: number;
let run: number;
let cred: number;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-rules-"));
  db = (await import("@/server/db/index")).getDb();
  q = await import("@/server/db/queries/rules");
  const { createSyncRun } = await import("@/server/db/queries/sync-runs");
  const { insertTransactions } = await import("@/server/db/queries/transactions");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  cred = db
    .prepare(
      "INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag) VALUES (?, 'isracard', 'T', x'00', x'00', x'00')",
    )
    .run(ws).lastInsertRowid as number;
  run = createSyncRun(ws, "isracard", cred, "2026-10-01");
  const base = {
    accountNumber: "1",
    type: "normal" as const,
    date: "2026-10-01T00:00:00.000Z",
    processedDate: "2026-11-10T00:00:00.000Z",
    originalCurrency: "ILS",
    status: "completed" as const,
  };
  insertTransactions(
    ws,
    [
      { ...base, originalAmount: -50, chargedAmount: -50, description: "וולט תל אביב 55" },
      { ...base, originalAmount: -900, chargedAmount: -900, description: "העברה לחיסכון" },
    ],
    "isracard",
    cred,
    run,
  );
});

describe("applyRulesToSyncRun", () => {
  it("sets category and kind from stored rules and reports the count", () => {
    const cat = (
      db
        .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
        .get(ws) as { id: number }
    ).id;
    q.createRule(ws, { field: "merchant", op: "contains", value: "וולט", categoryId: cat });
    q.createRule(ws, { field: "merchant", op: "contains", value: "חיסכון", kind: "transfer" });
    expect(q.applyRulesToSyncRun(ws, run)).toBe(2);
    const rows = db
      .prepare(
        "SELECT description, category_id, category_source, kind FROM transactions WHERE workspace_id = ? ORDER BY id",
      )
      .all(ws) as {
      description: string;
      category_id: number | null;
      category_source: string | null;
      kind: string;
    }[];
    expect(rows[0]).toMatchObject({ category_id: cat, category_source: "user", kind: "expense" });
    expect(rows[1].kind).toBe("transfer");
  });
  it("rejects an unsafe regex rule at creation", () => {
    expect(() => q.createRule(ws, { field: "merchant", op: "regex", value: "(a+)+$" })).toThrow(
      /unsafe/i,
    );
  });

  it("queues a rule category for review in review mode", async () => {
    const { setWorkspaceSetting } = await import("@/server/db/queries/settings");
    const { insertTransactions } = await import("@/server/db/queries/transactions");
    const cat = (
      db
        .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
        .get(ws) as { id: number }
    ).id;
    setWorkspaceSetting(ws, "categorization_mode", "review");
    q.createRule(ws, {
      field: "merchant",
      op: "contains",
      value: "REVIEWRULE",
      categoryId: cat,
    });
    insertTransactions(
      ws,
      [
        {
          accountNumber: "1",
          type: "normal" as const,
          date: "2026-10-02T00:00:00.000Z",
          processedDate: "2026-10-02T00:00:00.000Z",
          originalAmount: -20,
          chargedAmount: -20,
          originalCurrency: "ILS",
          status: "completed" as const,
          description: "REVIEWRULE SHOP",
        },
      ],
      "isracard",
      cred,
      run,
    );
    q.applyRulesToSyncRun(ws, run);
    const row = db
      .prepare(
        "SELECT category_id AS categoryId, needs_review AS needsReview FROM transactions WHERE description = 'REVIEWRULE SHOP'",
      )
      .get() as { categoryId: number | null; needsReview: number };
    expect(row).toMatchObject({ categoryId: cat, needsReview: 1 });
    setWorkspaceSetting(ws, "categorization_mode", "hybrid");
  });
});

describe("createRule validation", () => {
  it("rejects an operator that cannot apply to the field", () => {
    expect(() =>
      q.createRule(ws, { field: "amount", op: "regex", value: "1", kind: "transfer" }),
    ).toThrow(/operator/i);
    expect(() =>
      q.createRule(ws, { field: "merchant", op: "gt", value: "1", kind: "transfer" }),
    ).toThrow(/operator/i);
  });
  it("rejects a non-numeric amount", () => {
    expect(() =>
      q.createRule(ws, { field: "amount", op: "gt", value: "abc", kind: "transfer" }),
    ).toThrow(/number/i);
  });
  it("rejects a category from another workspace", () => {
    const other = db.prepare("INSERT INTO workspaces (name, slug) VALUES ('Other', 'other')").run()
      .lastInsertRowid as number;
    const foreign = db
      .prepare(
        "INSERT INTO categories (workspace_id, name, color, icon, kind) VALUES (?, 'X', '#000', 'tag', 'expense')",
      )
      .run(other).lastInsertRowid as number;
    expect(() =>
      q.createRule(ws, { field: "merchant", op: "contains", value: "x", categoryId: foreign }),
    ).toThrow(/category/i);
  });
  it("rejects a value that normalizes to nothing", () => {
    expect(() =>
      q.createRule(ws, { field: "merchant", op: "contains", value: " . ", kind: "transfer" }),
    ).toThrow(/merchant/i);
    expect(() =>
      q.createRule(ws, { field: "merchant", op: "equals", value: "branch", kind: "transfer" }),
    ).toThrow(/merchant/i);
  });
  it("rejects an empty regex or blank amount that would match every row", () => {
    expect(() =>
      q.createRule(ws, { field: "merchant", op: "regex", value: "", kind: "transfer" }),
    ).toThrow(/merchant|regex/i);
    expect(() =>
      q.createRule(ws, { field: "merchant", op: "regex", value: "   ", kind: "transfer" }),
    ).toThrow(/merchant|regex/i);
    expect(() =>
      q.createRule(ws, { field: "amount", op: "gt", value: "  ", kind: "transfer" }),
    ).toThrow(/number|merchant/i);
  });
});

describe("previewRule / applyRuleToPast", () => {
  it("counts matches, skips rows the user categorized, and applies to the rest", async () => {
    const { insertTransactions } = await import("@/server/db/queries/transactions");
    const cred = (db.prepare("SELECT id FROM bank_credentials LIMIT 1").get() as { id: number }).id;
    const base = {
      accountNumber: "1",
      type: "normal" as const,
      date: "2026-09-01T00:00:00.000Z",
      processedDate: "2026-10-10T00:00:00.000Z",
      originalCurrency: "ILS",
      status: "completed" as const,
    };
    insertTransactions(
      ws,
      [
        { ...base, originalAmount: -30, chargedAmount: -30, description: "סופר פארם רמת גן" },
        { ...base, originalAmount: -40, chargedAmount: -40, description: "סופר פארם חיפה" },
        { ...base, originalAmount: -45, chargedAmount: -45, description: "סופר פארם אילת" },
      ],
      "isracard",
      cred,
      run,
    );
    const [cat, other] = (
      db
        .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 2")
        .all(ws) as { id: number }[]
    ).map((r) => r.id);
    db.prepare(
      "UPDATE transactions SET category_id = ?, category_source = 'user' WHERE description = 'סופר פארם אילת'",
    ).run(other);
    db.prepare(
      "UPDATE transactions SET needs_review = 1 WHERE description LIKE 'סופר פארם%'",
    ).run();
    const rule = {
      field: "merchant" as const,
      op: "contains" as const,
      value: "סופר פארם",
      categoryId: cat,
    };

    const p = q.previewRule(ws, rule);
    expect(p.count).toBe(2);
    expect(p.sample).toHaveLength(2);
    expect(p.sample).not.toContain("סופר פארם אילת");

    expect(q.applyRuleToPast(ws, rule)).toBe(2);
    const rows = db
      .prepare(
        "SELECT description, category_id, needs_review FROM transactions WHERE description LIKE 'סופר פארם%' ORDER BY id",
      )
      .all() as { description: string; category_id: number; needs_review: number }[];
    expect(rows.map((r) => r.category_id)).toEqual([cat, cat, other]);
    expect(rows.map((r) => r.needs_review)).toEqual([0, 0, 1]);
    expect(q.previewRule(ws, rule).count).toBe(0);
  });
});

describe("rule application undo", () => {
  it("snapshots the matched rows before applying and restores them", async () => {
    const { insertTransactions } = await import("@/server/db/queries/transactions");
    const cred = (db.prepare("SELECT id FROM bank_credentials LIMIT 1").get() as { id: number }).id;
    const [oldCategory, newCategory] = (
      db
        .prepare(
          "SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' ORDER BY id LIMIT 2",
        )
        .all(ws) as { id: number }[]
    ).map((r) => r.id);
    const base = {
      accountNumber: "1",
      type: "normal" as const,
      date: "2026-08-01T00:00:00.000Z",
      processedDate: "2026-09-10T00:00:00.000Z",
      originalCurrency: "ILS",
      status: "completed" as const,
    };
    insertTransactions(
      ws,
      [
        { ...base, originalAmount: -11, chargedAmount: -11, description: "undo-snapshot-one" },
        { ...base, originalAmount: -12, chargedAmount: -12, description: "undo-snapshot-two" },
      ],
      "isracard",
      cred,
      run,
    );
    db.prepare(
      "UPDATE transactions SET category_id = ?, category_source = 'ai', category_origin = 'merchant', needs_review = 1 WHERE description LIKE 'undo-snapshot%'",
    ).run(oldCategory);

    const rule = {
      field: "merchant" as const,
      op: "contains" as const,
      value: "undo-snapshot",
      categoryId: newCategory,
    };
    const { applied, undoToken } = q.applyRuleToPastWithUndo(ws, rule);
    expect(applied).toBe(2);
    expect(undoToken).toBeTruthy();
    const read = () =>
      db
        .prepare(
          "SELECT category_id, category_source, category_origin, needs_review FROM transactions WHERE description LIKE 'undo-snapshot%' ORDER BY id",
        )
        .all() as {
        category_id: number;
        category_source: string;
        category_origin: string;
        needs_review: number;
      }[];
    expect(
      read().every(
        (r) =>
          r.category_id === newCategory &&
          r.category_source === "user" &&
          r.category_origin === "rule" &&
          r.needs_review === 0,
      ),
    ).toBe(true);

    q.undoRuleApplication(ws, undoToken!);
    expect(
      read().every(
        (r) =>
          r.category_id === oldCategory &&
          r.category_source === "ai" &&
          r.category_origin === "merchant" &&
          r.needs_review === 1,
      ),
    ).toBe(true);
  });
});
