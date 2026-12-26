import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let categorizeImportRows: typeof import("@/server/lib/import/categorize").categorizeImportRows;
let importRuleMatches: typeof import("@/server/lib/import/categorize").importRuleMatches;
let normalizeMerchant: typeof import("@/lib/merchant-normalize").normalizeMerchant;

beforeAll(async () => {
  pg = await createTestDatabase("penny_import_cat");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    `INSERT INTO workspaces (id, name, slug) VALUES
       (1, 'Default', 'default'), (2, 'Other', 'other') ON CONFLICT DO NOTHING`,
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES (2, 'Other Workspace Cat', '#000000', 'expense')`,
  );
  ({ categorizeImportRows, importRuleMatches } = await import("@/server/lib/import/categorize"));
  ({ normalizeMerchant } = await import("@/lib/merchant-normalize"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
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

async function insertCategory(
  name: string,
  kind: "expense" | "income",
  parentId: number | null,
): Promise<number> {
  const result = await pg.owner.query(
    `INSERT INTO categories (workspace_id, parent_id, name, color, icon, kind)
     VALUES (1, $1, $2, '#000000', 'tag', $3) RETURNING id::text AS id`,
    [parentId, name, kind],
  );
  return Number(result.rows[0].id);
}

async function remember(description: string, categoryId: number, kind: "expense" | "income") {
  await pg.owner.query(
    `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source, hit_count)
     VALUES (1, $1, $2, $3, 'user', 0)
     ON CONFLICT (workspace_id, merchant_key) DO UPDATE SET
       category_id = EXCLUDED.category_id, kind = EXCLUDED.kind`,
    [normalizeMerchant(description), categoryId, kind],
  );
}

async function insertRule(input: {
  field?: string;
  op?: string;
  value: string;
  categoryId?: number | null;
  kind?: string | null;
}): Promise<number> {
  const result = await pg.owner.query(
    `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
     VALUES (1, $1, $2, $3, $4, $5) RETURNING id::text AS id`,
    [
      input.field ?? "merchant",
      input.op ?? "contains",
      input.value,
      input.categoryId ?? null,
      input.kind ?? null,
    ],
  );
  return Number(result.rows[0].id);
}

describe("server categorizer branches", () => {
  it("returns an empty map for no candidates", async () => {
    expect((await categorizeImportRows(1, [])).size).toBe(0);
  });

  it("resolves remembered leaf, parent and invalid category mappings", async () => {
    const parentId = await insertCategory("Branch Parent", "expense", null);
    const leafId = await insertCategory("Branch Leaf", "expense", parentId);
    const incomeId = await insertCategory("Branch Income Parent", "income", null);
    await insertCategory("Branch Income Leaf", "income", incomeId);

    await remember("Branch leaf merchant", leafId, "expense");
    await remember("Branch parent merchant", parentId, "expense");
    await remember("Branch wrong kind merchant", incomeId, "expense");

    // A deleted category leaves a dangling memory row; a category from another workspace is not
    // visible here and exercises the same fallback.
    const otherCategory = await pg.owner.query(
      "SELECT id::text AS id FROM categories WHERE workspace_id = 2 LIMIT 1",
    );
    await remember("Branch missing category merchant", Number(otherCategory.rows[0].id), "expense");

    const out = await categorizeImportRows(1, [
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

  it("does not load rules twice when the caller already computed them", async () => {
    const categoryId = await insertCategory("Branch Precomputed", "expense", null);
    const out = await categorizeImportRows(
      1,
      [candidate({ rowIndex: 0, description: "No rule here" })],
      {
        ruleMatches: new Map([
          [0, { categoryId, kind: null }],
          [1, { categoryId, kind: "income" }],
        ]),
      },
    );
    expect(out.get(0)).toMatchObject({ categoryId, source: "rule" });

    const missing = await categorizeImportRows(1, [candidate({ rowIndex: 0 })], {
      ruleMatches: new Map(),
    });
    expect(missing.get(0)?.source).not.toBe("rule");
  });

  it("falls back to an empty account number and applies a live rule", async () => {
    const categoryId = await insertCategory("Branch Rule Category", "expense", null);
    const ruleId = await insertRule({
      value: "Branch rule merchant",
      categoryId,
      kind: "income",
    });
    try {
      const out = await categorizeImportRows(1, [
        candidate({ rowIndex: 0, description: "Branch rule merchant", accountId: 999_999 }),
      ]);
      expect(out.get(0)).toMatchObject({ categoryId, source: "rule" });
    } finally {
      await pg.owner.query("DELETE FROM rules WHERE id = $1", [ruleId]);
    }
  });

  it("handles ai categories and requested file categories", async () => {
    const categoryId = await insertCategory("Branch Ai Category", "expense", null);
    const out = await categorizeImportRows(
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
  it("returns immediately when the workspace has no rules", async () => {
    await pg.owner.query("DELETE FROM rules WHERE workspace_id = 1");
    expect(
      (await importRuleMatches(1, [{ description: "x", signedAmount: -1, accountId: 1 }])).size,
    ).toBe(0);
  });

  it("maps a kind-only rule and a category-only rule to null counterparts", async () => {
    const categoryId = await insertCategory("Branch Match Category", "expense", null);
    const kindOnly = await insertRule({ value: "Branch kind only", kind: "income" });
    const categoryOnly = await insertRule({ value: "Branch category only", categoryId });
    try {
      const matches = await importRuleMatches(1, [
        { description: "Branch kind only", signedAmount: -5, accountId: 999_999 },
        { description: "Branch category only", signedAmount: -5, accountId: 999_999 },
        { description: "Branch no match", signedAmount: -5, accountId: 1 },
      ]);
      expect(matches.get(0)).toEqual({ categoryId: null, kind: "income" });
      expect(matches.get(1)).toEqual({ categoryId, kind: null });
      expect(matches.has(2)).toBe(false);
    } finally {
      await pg.owner.query("DELETE FROM rules WHERE id = ANY($1::bigint[])", [
        [kindOnly, categoryOnly],
      ]);
    }
  });
});
