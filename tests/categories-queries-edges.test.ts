import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: the category tree is both the Settings organizer and the set of leaves AI may target.
// These cases pin empty workspaces, the two-level move rules, the bulk budget switch and the
// cascading cleanup performed when a leaf is deleted.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-categories-queries-"));

let db: Database.Database;
let c: typeof import("@/server/db/queries/categories");
let ws = 0;
let other = 0;
let empty = 0;
let parentA = 0;
let parentB = 0;
let childA = 0;
let childA2 = 0;
let standalone = 0;
let incomeParent = 0;
let incomeChild = 0;

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  c = await import("@/server/db/queries/categories");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Categories").id;
  other = createWorkspace("Other categories").id;
  empty = Number(
    db
      .prepare(
        "INSERT INTO workspaces (name, slug) VALUES ('Empty categories', 'empty-categories')",
      )
      .run().lastInsertRowid,
  );

  parentA = c.createParentCategory(ws, {
    name: "Test Group",
    kind: "expense",
    color: "#123456",
    icon: "box",
    description: "  group description  ",
  }).id;
  parentB = c.createParentCategory(ws, { name: "Second Group", kind: "expense" }).id;
  childA = c.createParentCategory(ws, {
    name: "Test Child",
    kind: "expense",
    parentId: parentA,
  }).id;
  childA2 = c.createParentCategory(ws, {
    name: "Another Child",
    kind: "expense",
    parentId: parentA,
  }).id;
  standalone = c.createParentCategory(ws, { name: "Standalone", kind: "expense" }).id;
  incomeParent = c.createParentCategory(ws, { name: "Income Group", kind: "income" }).id;
  incomeChild = c.createParentCategory(ws, {
    name: "Income Child",
    kind: "income",
    parentId: incomeParent,
  }).id;
});

describe("category readers", () => {
  it("returns nothing for a workspace with no categories", () => {
    expect(c.getAllCategories(empty)).toEqual([]);
    expect(c.getAllCategories(empty, "expense", { leavesOnly: true })).toEqual([]);
    expect([...c.getParentIds(empty)]).toEqual([]);
    expect(c.getCategoryTree(empty)).toEqual({ tree: [], orphans: [] });
    expect(c.listCategoryChildren(empty, 1)).toEqual([]);
    expect(c.getCategoryById(empty, parentA)).toBeNull();
    expect(c.getCategoryByName(empty, "Test Group")).toBeNull();
  });

  it("filters by kind and leaves, and reads by id or case-insensitive name", () => {
    const expenses = c.getAllCategories(ws, "expense").map((row) => row.id);
    expect(expenses).toContain(parentA);
    expect(expenses).toContain(childA);
    expect(expenses).not.toContain(incomeChild);

    const leaves = c.getAllCategories(ws, "expense", { leavesOnly: true }).map((row) => row.id);
    expect(leaves).toContain(childA);
    expect(leaves).toContain(standalone);
    expect(leaves).not.toContain(parentA);

    expect(c.getCategoryById(ws, childA)).toMatchObject({
      name: "Test Child",
      parentId: parentA,
    });
    expect(c.getCategoryByName(ws, "test child")).toMatchObject({ id: childA });
    expect(c.getCategoryById(other, childA)).toBeNull();
    expect(c.getCategoryByName(other, "Test Child")).toBeNull();
  });

  it("builds the two-level tree and reports childless categories as orphans", () => {
    const { tree, orphans } = c.getCategoryTree(ws, "expense");
    const group = tree.find((node) => node.parent.id === parentA);
    expect(group?.children.map((row) => row.id).sort()).toEqual([childA, childA2].sort());
    expect(orphans.map((row) => row.id)).toContain(standalone);
    expect(orphans.map((row) => row.id)).not.toContain(parentA);

    const parentIds = c.getParentIds(ws);
    expect(parentIds.has(parentA)).toBe(true);
    expect(parentIds.has(incomeParent)).toBe(true);
    expect(parentIds.has(childA)).toBe(false);
    expect(parentIds.has(standalone)).toBe(false);

    const income = c.getCategoryTree(ws, "income");
    expect(income.tree.find((node) => node.parent.id === incomeParent)?.children[0].id).toBe(
      incomeChild,
    );
    expect(income.tree.some((node) => node.parent.id === parentA)).toBe(false);
  });

  it("lists children alphabetically and keeps workspaces apart", () => {
    expect(c.listCategoryChildren(ws, parentA).map((row) => row.name)).toEqual([
      "Another Child",
      "Test Child",
    ]);
    expect(c.listCategoryChildren(ws, childA)).toEqual([]);
    expect(c.listCategoryChildren(other, parentA)).toEqual([]);
  });
});

describe("category updates", () => {
  it("renames and recolours, rejects duplicates, and scopes every write", () => {
    expect(c.updateCategoryLook(ws, childA, { color: "#abcdef" })).toBe("ok");
    expect(c.getCategoryById(ws, childA)?.name).toBe("Test Child");

    expect(c.updateCategoryLook(ws, childA, { name: "another child" })).toBe("duplicate");
    expect(c.getCategoryById(ws, childA)?.name).toBe("Test Child");

    expect(c.updateCategoryLook(other, childA, { name: "Nope" })).toBe("not-found");
    expect(c.updateCategoryLook(ws, 999_999, { name: "Nope" })).toBe("not-found");
    expect(c.updateCategoryLook(ws, childA, { name: "Renamed Child" })).toBe("ok");
    expect(c.getCategoryById(ws, childA)?.name).toBe("Renamed Child");
  });

  it("normalizes descriptions, spending types and budget modes", () => {
    expect(c.updateCategoryDescription(ws, childA, "  morning coffee  ")).toBe(true);
    expect(c.getCategoryById(ws, childA)?.description).toBe("morning coffee");
    expect(c.updateCategoryDescription(ws, childA, "   ")).toBe(true);
    expect(c.getCategoryById(ws, childA)?.description).toBeNull();
    expect(c.updateCategoryDescription(ws, childA, null)).toBe(true);
    expect(c.updateCategoryDescription(other, childA, "x")).toBe(false);
    expect(c.updateCategoryDescription(ws, 999_999, "x")).toBe(false);

    expect(c.updateCategorySpendingType(ws, childA, { needType: "need" })).toBe(true);
    expect(c.getCategoryById(ws, childA)).toMatchObject({
      needType: "need",
      costType: "variable",
    });
    expect(c.updateCategorySpendingType(ws, childA, { costType: "fixed" })).toBe(true);
    expect(c.getCategoryById(ws, childA)).toMatchObject({
      needType: "need",
      costType: "fixed",
    });
    expect(c.updateCategorySpendingType(other, childA, { needType: "want" })).toBe(false);
    expect(c.updateCategorySpendingType(ws, 999_999, { needType: "want" })).toBe(false);

    expect(c.updateCategoryBudgetMode(ws, childA, "tracking")).toBe(true);
    expect(c.getCategoryById(ws, childA)?.budgetMode).toBe("tracking");
    expect(c.updateCategoryBudgetMode(other, childA, "budgeted")).toBe(false);
    expect(c.updateCategoryBudgetMode(ws, 999_999, "budgeted")).toBe(false);
  });

  it("bulk-sets expense budget modes, including the empty reset list", () => {
    c.updateCategoryBudgetMode(ws, incomeParent, "tracking");
    c.updateCategoryBudgetMode(ws, standalone, "budgeted");
    c.updateCategoryBudgetMode(ws, parentB, "tracking");

    c.setBudgetModesBulk(ws, [standalone]);
    expect(c.getCategoryById(ws, standalone)?.budgetMode).toBe("budgeted");
    expect(c.getCategoryById(ws, parentB)?.budgetMode).toBe("tracking");
    expect(c.getCategoryById(ws, incomeParent)?.budgetMode).toBe("tracking");

    c.setBudgetModesBulk(ws, []);
    expect(c.getCategoryById(ws, standalone)?.budgetMode).toBe("tracking");
    expect(c.getCategoryById(ws, parentB)?.budgetMode).toBe("tracking");

    c.setCategoryParent(ws, standalone, parentB);
    expect(c.getCategoryById(ws, standalone)?.parentId).toBe(parentB);
  });
});

describe("category moves", () => {
  it("accepts a top-level parent and a move back to the root", () => {
    expect(c.setCategoryParent(ws, childA, parentA)).toMatchObject({
      ok: true,
      category: { parentId: parentA },
    });
    expect(c.setCategoryParent(ws, childA, null)).toMatchObject({
      ok: true,
      category: { parentId: null },
    });
  });

  it("rejects missing rows, self-parenting, nested targets and kind mismatches", () => {
    expect(c.setCategoryParent(ws, 999_999, parentA)).toEqual({
      ok: false,
      reason: "not-found",
    });
    expect(c.setCategoryParent(ws, childA, childA)).toEqual({
      ok: false,
      reason: "self-parent",
    });
    expect(c.setCategoryParent(ws, childA, 999_999)).toEqual({
      ok: false,
      reason: "target-not-found",
    });
    expect(c.setCategoryParent(ws, childA, childA2)).toEqual({
      ok: false,
      reason: "not-leaf-target",
    });
    expect(c.setCategoryParent(ws, childA, incomeParent)).toEqual({
      ok: false,
      reason: "kind-mismatch",
    });
    expect(c.setCategoryParent(ws, parentA, parentB)).toEqual({
      ok: false,
      reason: "child-has-children",
    });
    expect(c.setCategoryParent(other, childA, parentA)).toEqual({
      ok: false,
      reason: "not-found",
    });
  });
});

describe("category creation", () => {
  it("uses supplied appearance and trimmed descriptions", () => {
    const created = c.createParentCategory(ws, {
      name: "  Styled  ",
      kind: "expense",
      color: "#a1b2c3",
      icon: "star",
      description: "  notes  ",
    });
    expect(created).toMatchObject({
      name: "Styled",
      color: "#a1b2c3",
      icon: "star",
      description: "notes",
      needType: "want",
      costType: "variable",
      budgetMode: "budgeted",
    });
  });

  it("picks a deterministic color and icon, and derives a child shade", () => {
    const first = c.createParentCategory(ws, { name: "Default One", kind: "expense" });
    const sameName = c.createParentCategory(other, { name: "Default One", kind: "income" });
    expect(first.icon).toBe("circle-dot");
    expect(first.description).toBeNull();
    expect(first.color).toMatch(/^#[0-9A-F]{6}$/);
    expect(sameName.color).toBe(first.color);

    const child = c.createParentCategory(ws, {
      name: "Default Child",
      kind: "expense",
      parentId: parentA,
    });
    expect(child.color).toMatch(/^#[0-9A-F]{6}$/);
    expect(child.color).not.toBe(first.color);
  });

  it("rejects a duplicate name in the same workspace", () => {
    expect(() => c.createParentCategory(ws, { name: "Test Group", kind: "expense" })).toThrow();
  });

  it("reuses an existing name and attaches mapped seeds to a top-level parent", () => {
    const seedWs = Number(
      db.prepare("INSERT INTO workspaces (name, slug) VALUES ('Seed target', 'seed-target')").run()
        .lastInsertRowid,
    );
    const food = c.createParentCategory(seedWs, { name: "Food", kind: "expense" });
    const groceries = c.ensureCategory(seedWs, "Groceries", "cart", "expense");
    expect(groceries.parentId).toBe(food.id);
    expect(c.ensureCategory(seedWs, " groceries ", "basket", "expense").id).toBe(groceries.id);

    const transportParent = c.createParentCategory(seedWs, {
      name: "Transportation",
      kind: "expense",
    });
    expect(c.setCategoryParent(seedWs, transportParent.id, food.id)).toMatchObject({ ok: true });
    const transport = c.ensureCategory(seedWs, "Transport", "tram-front", "expense");
    expect(transport.parentId).toBeNull();

    const orphanWs = Number(
      db.prepare("INSERT INTO workspaces (name, slug) VALUES ('Seed orphan', 'seed-orphan')").run()
        .lastInsertRowid,
    );
    expect(c.ensureCategory(orphanWs, "Groceries", "cart", "expense").parentId).toBeNull();
    expect(c.ensureCategory(orphanWs, "Brand New", "circle", "expense").id).toBeGreaterThan(0);
  });
});

describe("category deletion", () => {
  it("refuses parents, scopes the lookup, and clears references before deleting a leaf", () => {
    const syncRun = Number(
      db
        .prepare(
          `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
           VALUES (?, 'manual', '2026-01-01', 'completed', '2026-01-01')`,
        )
        .run(ws).lastInsertRowid,
    );
    const doomed = c.createParentCategory(ws, { name: "Doomed", kind: "expense" });
    const txn = Number(
      db
        .prepare(
          `INSERT INTO transactions
             (workspace_id, account_number, date, processed_date, original_amount, original_currency,
              charged_amount, charged_currency, description, type, status, provider, sync_run_id,
              dedup_hash, kind, category_id, category_source)
           VALUES (?, '1000', '2026-01-10', '2026-01-10', -25, 'ILS', -25, 'ILS',
                   'Doomed purchase', 'normal', 'completed', 'manual', ?, 'doomed-category', 'expense',
                   ?, 'user')`,
        )
        .run(ws, syncRun, doomed.id).lastInsertRowid,
    );
    db.prepare(
      "INSERT INTO budgets (workspace_id, category_id, monthly_amount) VALUES (?, ?, 100)",
    ).run(ws, doomed.id);
    db.prepare(
      `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
       VALUES (?, 'doomed merchant', ?, 'expense', 'user')`,
    ).run(ws, doomed.id);

    expect(c.deleteCategory(other, doomed.id)).toEqual({ ok: false, reason: "not-found" });
    expect(c.deleteCategory(ws, 999_999)).toEqual({ ok: false, reason: "not-found" });
    expect(c.deleteCategory(ws, parentA)).toMatchObject({
      ok: false,
      reason: "has-children",
      children: expect.arrayContaining([expect.objectContaining({ id: childA2 })]),
    });
    expect(c.getCategoryById(ws, parentA)).not.toBeNull();

    expect(c.deleteCategory(ws, doomed.id)).toEqual({
      ok: true,
      deletedCategoryId: doomed.id,
      unassignedTransactionCount: 1,
    });
    expect(c.getCategoryById(ws, doomed.id)).toBeNull();
    expect(
      db
        .prepare(
          "SELECT category_id AS categoryId, category_source AS source FROM transactions WHERE id = ?",
        )
        .get(txn),
    ).toEqual({ categoryId: null, source: null });
    expect(
      db
        .prepare("SELECT 1 FROM budgets WHERE workspace_id = ? AND category_id = ?")
        .get(ws, doomed.id),
    ).toBeUndefined();
    expect(
      db
        .prepare("SELECT 1 FROM merchant_categories WHERE workspace_id = ? AND category_id = ?")
        .get(ws, doomed.id),
    ).toBeUndefined();
    expect(c.deleteCategory(ws, doomed.id)).toEqual({ ok: false, reason: "not-found" });
  });
});
