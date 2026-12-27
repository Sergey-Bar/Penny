import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-categories-"));

import {
  createCategory,
  createPgClient,
  deleteCategory,
  listCategoriesV3,
  runPostgresMigrations,
  setBudgetModesBulk,
  updateCategory,
  type CreateCategoryInput,
  type SqlClient,
  type UpdateCategoryInput,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let legacy: typeof import("@/server/db/queries/categories");
let ws = 0;
let seededLeafId = 0;

function insertTransaction(categoryId: number, runId: number): void {
  sqlite
    .prepare(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, category_id)
       VALUES (?, '1001', '2026-02-10', '2026-02-10', -10, 'ILS', -10, 'ILS', 'Delete me',
               'normal', 'completed', 'leumi', ?, 'categories-delete', 'expense', ?)`,
    )
    .run(ws, runId, categoryId);
}

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Categories v3").id;
  seededLeafId = legacy.createParentCategory(ws, {
    name: "QA Delete",
    kind: "expense",
    color: "#123456",
  }).id;
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  insertTransaction(seededLeafId, runId);
}

const shape = (category: {
  name: string;
  parentId: number | null;
  color: string;
  icon: string | null;
  kind: string;
  budgetMode: string;
  description: string | null;
  needType: string | null;
  costType: string | null;
  key: string | null;
}) => ({
  name: category.name,
  parentId: category.parentId,
  color: category.color,
  icon: category.icon,
  kind: category.kind,
  budgetMode: category.budgetMode,
  description: category.description,
  needType: category.needType,
  costType: category.costType,
  key: category.key,
});

const CREATE: CreateCategoryInput = {
  name: "QA Category",
  kind: "expense",
  color: "#A4C386",
  icon: "circle-dot",
};

describe("v3 categories parity and writes", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_categories_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    legacy = await import("@/server/db/queries/categories");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:categories-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy category list", async () => {
    const expected = legacy.getAllCategories(ws);
    const actual = await listCategoriesV3(client, String(ws));
    expect(actual.map((category) => category.name)).toEqual(
      expected.map((category) => category.name),
    );
    expect(actual.find((category) => category.name === "QA Delete")).toMatchObject({
      parentId: null,
      color: "#123456",
      kind: "expense",
      budgetMode: "budgeted",
    });
    expect(
      (await listCategoriesV3(client, String(ws), { kind: "income" })).every(
        (c) => c.kind === "income",
      ),
    ).toBe(true);
    expect(
      (await listCategoriesV3(client, String(ws), { leavesOnly: true })).every(
        (category) => !actual.some((candidate) => candidate.parentId === category.id),
      ),
    ).toBe(true);
  });

  it("creates, updates, moves, toggles and deletes like v2.2", async () => {
    const legacyCreated = legacy.createParentCategory(ws, CREATE);
    const created = await createCategory(client, String(ws), CREATE);
    expect(shape(created)).toEqual(shape(legacyCreated));
    expect(created).toMatchObject({
      name: "QA Category",
      color: "#A4C386",
      budgetMode: "budgeted",
    });

    const patch: UpdateCategoryInput = {
      name: "QA Renamed",
      color: "#E7A875",
      needType: "need",
      costType: "fixed",
      budgetMode: "tracking",
      vatDeductible: true,
      description: "Updated",
    };
    legacy.updateCategoryLook(ws, legacyCreated.id, { name: patch.name, color: patch.color });
    legacy.updateCategorySpendingType(ws, legacyCreated.id, {
      needType: patch.needType,
      costType: patch.costType,
    });
    legacy.updateCategoryBudgetMode(ws, legacyCreated.id, patch.budgetMode!);
    legacy.updateCategoryVatDeductible(ws, legacyCreated.id, true);
    legacy.updateCategoryDescription(ws, legacyCreated.id, patch.description!);
    const updated = await updateCategory(client, String(ws), created.id, patch);
    const legacyUpdated = legacy.getCategoryById(ws, legacyCreated.id)!;
    expect(shape(updated)).toEqual(shape(legacyUpdated));

    const legacyChild = legacy.createParentCategory(ws, {
      name: "QA Child",
      kind: "expense",
      parentId: legacyCreated.id,
    });
    const child = await createCategory(client, String(ws), {
      name: "QA Child",
      kind: "expense",
      parentId: created.id,
    });
    expect(shape(child)).toEqual(shape(legacyChild));
    expect(child.color).toBe(legacyChild.color);
    expect(child.parentId).toBe(created.id);

    legacy.setBudgetModesBulk(ws, [legacyChild.id]);
    await setBudgetModesBulk(client, String(ws), [child.id]);
    const legacyModes = Object.fromEntries(
      legacy
        .getAllCategories(ws, "expense")
        .map((category) => [category.name, category.budgetMode]),
    );
    const pgModes = Object.fromEntries(
      (await listCategoriesV3(client, String(ws), { kind: "expense" })).map((category) => [
        category.name,
        category.budgetMode,
      ]),
    );
    expect(pgModes).toEqual(legacyModes);
    expect(pgModes["QA Child"]).toBe("budgeted");
    expect(pgModes["QA Renamed"]).toBe("tracking");

    const legacyBlocked = legacy.deleteCategory(ws, legacyCreated.id);
    const pgBlocked = await deleteCategory(client, String(ws), created.id);
    expect(pgBlocked).toEqual({
      ok: false,
      reason: "has-children",
      children: [{ id: child.id, name: "QA Child" }],
    });
    expect(legacyBlocked).toMatchObject({ ok: false, reason: "has-children" });

    expect(await deleteCategory(client, String(ws), child.id)).toMatchObject({
      ok: true,
      unassignedTransactionCount: 0,
    });
    expect(legacy.deleteCategory(ws, legacyChild.id)).toMatchObject({
      ok: true,
      unassignedTransactionCount: 0,
    });
    expect(await deleteCategory(client, String(ws), created.id)).toMatchObject({
      ok: true,
      unassignedTransactionCount: 0,
    });
    expect(legacy.deleteCategory(ws, legacyCreated.id)).toMatchObject({
      ok: true,
      unassignedTransactionCount: 0,
    });

    const actions = (
      await client.all<{ action: string }>(
        "SELECT action FROM audit_log WHERE workspace_id = $1 AND entity_type = 'categories' ORDER BY id",
        [String(ws)],
      )
    ).map((row) => row.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "category.create",
        "category.update",
        "category.budget-modes",
        "category.delete",
      ]),
    );
  });

  it("unassigns transactions when the category is deleted", async () => {
    const legacyResult = legacy.deleteCategory(ws, seededLeafId);
    expect(legacyResult).toMatchObject({ ok: true, unassignedTransactionCount: 1 });
    const pgCategory = (await listCategoriesV3(client, String(ws))).find(
      (category) => category.name === "QA Delete",
    )!;
    const pgResult = await deleteCategory(client, String(ws), pgCategory.id);
    expect(pgResult).toMatchObject({ ok: true, unassignedTransactionCount: 1 });
    const txn = await client.get<{ category_id: string | null }>(
      "SELECT category_id::text AS category_id FROM transactions WHERE workspace_id = $1 AND description = 'Delete me'",
      [String(ws)],
    );
    expect(txn?.category_id).toBeNull();
  });

  it("rejects invalid moves and duplicate names without writing", async () => {
    const parent = await createCategory(client, String(ws), {
      name: "QA Parent",
      kind: "expense",
      color: "#65C1D1",
    });
    const child = await createCategory(client, String(ws), {
      name: "QA Leaf",
      kind: "expense",
      parentId: parent.id,
    });
    await expect(
      updateCategory(client, String(ws), parent.id, { parentId: child.id }),
    ).rejects.toMatchObject({ code: "not-leaf-target" });
    await expect(
      createCategory(client, String(ws), { name: "qa parent", kind: "expense" }),
    ).rejects.toMatchObject({ code: "duplicate-name" });
    await expect(
      createCategory(client, String(ws), {
        name: "QA Child2",
        kind: "income",
        parentId: parent.id,
      }),
    ).rejects.toMatchObject({ code: "invalid-parent" });
    expect(await listCategoriesV3(client, "999999")).toEqual([]);
  });
});
