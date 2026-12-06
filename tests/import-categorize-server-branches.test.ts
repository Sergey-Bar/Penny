import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let getDb: typeof import("@/server/db/index").getDb;
let categorizeImportRows: typeof import("@/server/lib/import/categorize").categorizeImportRows;
let importRuleMatches: typeof import("@/server/lib/import/categorize").importRuleMatches;
let normalizeMerchant: typeof import("@/lib/merchant-normalize").normalizeMerchant;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-import-cat-"));
  getDb = (await import("@/server/db/index")).getDb;
  ({ categorizeImportRows, importRuleMatches } = await import("@/server/lib/import/categorize"));
  ({ normalizeMerchant } = await import("@/lib/merchant-normalize"));
});

const candidate = (overrides: Record<string, unknown> = {}) => ({
  rowIndex: 1,
  accountId: 1,
  description: "Branch merchant",
  kind: "expense" as const,
  refund: false,
  signedAmount: -10,
  ...overrides,
});

function insertCategory(name: string, kind: "expense" | "income", parentId: number | null) {
  return Number(
    getDb()
      .prepare(
        "INSERT INTO categories (workspace_id, parent_id, name, color, icon, kind) VALUES (1, ?, ?, '#000000', 'tag', ?)",
      )
      .run(parentId, name, kind).lastInsertRowid,
  );
}

function remember(description: string, categoryId: number, kind: "expense" | "income") {
  getDb()
    .prepare(
      `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source, hit_count)
       VALUES (1, ?, ?, ?, 'user', 0)
       ON CONFLICT(workspace_id, merchant_key) DO UPDATE SET
         category_id = excluded.category_id, kind = excluded.kind`,
    )
    .run(normalizeMerchant(description), categoryId, kind);
}

function insertRule(input: {
  field?: string;
  op?: string;
  value: string;
  categoryId?: number | null;
  kind?: string | null;
}) {
  return Number(
    getDb()
      .prepare(
        "INSERT INTO rules (workspace_id, field, op, value, category_id, kind) VALUES (1, ?, ?, ?, ?, ?)",
      )
      .run(
        input.field ?? "merchant",
        input.op ?? "contains",
        input.value,
        input.categoryId ?? null,
        input.kind ?? null,
      ).lastInsertRowid,
  );
}

describe("server categorizer branches", () => {
  it("returns an empty map for no candidates", () => {
    expect(categorizeImportRows(1, []).size).toBe(0);
  });

  it("resolves remembered leaf, parent and invalid category mappings", () => {
    const parentId = insertCategory("Branch Parent", "expense", null);
    const leafId = insertCategory("Branch Leaf", "expense", parentId);
    const incomeId = insertCategory("Branch Income Parent", "income", null);
    insertCategory("Branch Income Leaf", "income", incomeId);

    remember("Branch leaf merchant", leafId, "expense");
    remember("Branch parent merchant", parentId, "expense");
    remember("Branch wrong kind merchant", incomeId, "expense");

    // A deleted category leaves a dangling memory row; simulate the legacy data.
    getDb().pragma("foreign_keys = OFF");
    try {
      getDb()
        .prepare(
          `INSERT OR REPLACE INTO merchant_categories
             (workspace_id, merchant_key, category_id, kind, source, hit_count)
           VALUES (1, ?, 900001, 'expense', 'user', 0)`,
        )
        .run(normalizeMerchant("Branch missing category merchant"));
    } finally {
      getDb().pragma("foreign_keys = ON");
    }

    const out = categorizeImportRows(1, [
      candidate({ rowIndex: 0, description: "Branch leaf merchant" }),
      candidate({ rowIndex: 1, description: "Branch parent merchant" }),
      candidate({ rowIndex: 2, description: "Branch wrong kind merchant", kind: "expense" }),
      candidate({ rowIndex: 3, description: "Branch missing category merchant" }),
    ]);
    expect(out.get(0)).toMatchObject({ categoryId: leafId, source: "memory" });
    expect(out.get(1)).toMatchObject({ categoryId: parentId, source: "memory" });
    expect(out.get(2)?.source).not.toBe("memory");
    expect(out.get(3)?.source).not.toBe("memory");
  });

  it("does not load rules twice when the caller already computed them", () => {
    const categoryId = insertCategory("Branch Precomputed", "expense", null);
    const out = categorizeImportRows(1, [candidate({ rowIndex: 0, description: "No rule here" })], {
      ruleMatches: new Map([
        [0, { categoryId, kind: null }],
        [1, { categoryId, kind: "income" }],
      ]),
    });
    expect(out.get(0)).toMatchObject({ categoryId, source: "rule" });

    const missing = categorizeImportRows(1, [candidate({ rowIndex: 0 })], {
      ruleMatches: new Map(),
    });
    expect(missing.get(0)?.source).not.toBe("rule");
  });

  it("falls back to an empty account number and applies a live rule", () => {
    const categoryId = insertCategory("Branch Rule Category", "expense", null);
    const ruleId = insertRule({
      value: "Branch rule merchant",
      categoryId,
      kind: "income",
    });
    try {
      const out = categorizeImportRows(1, [
        candidate({ rowIndex: 0, description: "Branch rule merchant", accountId: 999_999 }),
      ]);
      expect(out.get(0)).toMatchObject({ categoryId, source: "rule" });
    } finally {
      getDb().prepare("DELETE FROM rules WHERE id = ?").run(ruleId);
    }
  });

  it("handles ai categories and requested file categories", () => {
    const categoryId = insertCategory("Branch Ai Category", "expense", null);
    const out = categorizeImportRows(
      1,
      [
        candidate({
          rowIndex: 0,
          description: "Branch ai merchant",
          aiCategoryId: categoryId,
        }),
        candidate({
          rowIndex: 1,
          description: "Branch file merchant",
          requestedCategoryName: "Branch Ai Category",
        }),
      ],
      { ruleMatches: new Map() },
    );
    expect(out.get(0)).toMatchObject({ categoryId, source: "ai" });
    expect(out.get(1)).toMatchObject({ categoryId, source: "file" });
  });
});

describe("import rule matches", () => {
  it("returns immediately when the workspace has no rules", () => {
    getDb().prepare("DELETE FROM rules WHERE workspace_id = 1").run();
    expect(importRuleMatches(1, [{ description: "x", signedAmount: -1, accountId: 1 }]).size).toBe(
      0,
    );
  });

  it("maps a kind-only rule and a category-only rule to null counterparts", () => {
    const categoryId = insertCategory("Branch Match Category", "expense", null);
    const kindOnly = insertRule({ value: "Branch kind only", kind: "income" });
    const categoryOnly = insertRule({ value: "Branch category only", categoryId });
    try {
      const matches = importRuleMatches(1, [
        { description: "Branch kind only", signedAmount: -5, accountId: 999_999 },
        { description: "Branch category only", signedAmount: -5, accountId: 999_999 },
        { description: "Branch no match", signedAmount: -5, accountId: 1 },
      ]);
      expect(matches.get(0)).toEqual({ categoryId: null, kind: "income" });
      expect(matches.get(1)).toEqual({ categoryId, kind: null });
      expect(matches.has(2)).toBe(false);
    } finally {
      getDb().prepare("DELETE FROM rules WHERE id IN (?, ?)").run(kindOnly, categoryOnly);
    }
  });
});
