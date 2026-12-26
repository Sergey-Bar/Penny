import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-cat-detail-"));

import {
  createPgClient,
  getCategoryDetail,
  runPostgresMigrations,
  type CategoryDetail,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { israelNoon, toLocalISODate } from "@/lib/dates";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let legacyRoute: typeof import("@/app/api/categories/[id]/detail/route");
let ws = 0;
let runId = 0;

const pad = (n: number) => String(n).padStart(2, "0");
const now = israelNoon();
const year = now.getFullYear();
const month = now.getMonth();
const CURRENT_FROM = `${year}-${pad(month + 1)}-01`;
const CURRENT_TO = toLocalISODate(new Date(year, month + 1, 0));
const currentDay = (day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;
const monthsAgo = (offset: number, day: number) =>
  toLocalISODate(new Date(year, month - offset, day));

const ids: Record<string, number> = {};

function insertTransaction(input: {
  date: string;
  description: string;
  amount: number;
  kind: "expense" | "income";
  categoryId: number;
  hash: string;
  needsReview?: boolean;
  flowType?: string;
  owner?: string | null;
  allocations?: { categoryId: number; amountCents: number }[];
  tags?: string[];
}): number {
  const id = Number(
    sqlite
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_id, needs_review, flow_type, owner)
         VALUES (?, '1001', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'leumi', ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        ws,
        input.date,
        input.date,
        input.amount,
        input.amount,
        input.description,
        runId,
        input.hash,
        input.kind,
        input.categoryId,
        input.needsReview ? 1 : 0,
        input.flowType ?? (input.kind === "income" ? "income" : "expense"),
        input.owner ?? null,
      ).lastInsertRowid,
  );
  (input.allocations ?? []).forEach((allocation, position) => {
    sqlite
      .prepare(
        `INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents)
         VALUES (?, ?, ?, ?)`,
      )
      .run(id, position, allocation.categoryId, allocation.amountCents);
  });
  for (const tag of input.tags ?? []) {
    sqlite
      .prepare("INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, ?)")
      .run(ws, id, tag);
  }
  return id;
}

async function seed(): Promise<void> {
  const legacyCategories = await import("@/server/db/queries/categories");
  const legacyBudgets = await import("@/server/db/queries/budgets");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Category detail v3").id;
  runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );

  const make = (name: string, kind: "expense" | "income", extra: Record<string, unknown> = {}) =>
    legacyCategories.createParentCategory(ws, { name, kind, ...extra } as never);

  ids.rollupParent = make("QA Rollup Group", "expense", { color: "#123456" }).id;
  ids.childOne = make("QA Child One", "expense", { parentId: ids.rollupParent }).id;
  ids.childTwo = make("QA Child Two", "expense", { parentId: ids.rollupParent }).id;
  ids.ownParent = make("QA Own Group", "expense", { color: "#654321" }).id;
  ids.childThree = make("QA Child Three", "expense", { parentId: ids.ownParent }).id;
  ids.leaf = make("QA Leaf", "expense", { color: "#abcdef" }).id;
  ids.allocLeaf = make("QA Alloc Leaf", "expense", { color: "#fedcba" }).id;
  ids.tracking = make("QA Tracking", "expense", { color: "#111111" }).id;
  ids.income = make("QA Income", "income", { color: "#222222" }).id;
  legacyCategories.updateCategoryBudgetMode(ws, ids.tracking, "tracking");

  legacyBudgets.setBudget(ws, ids.childOne, 300, false);
  legacyBudgets.setBudget(ws, ids.ownParent, 1000, false);
  legacyBudgets.setBudget(ws, ids.leaf, 200, false);

  insertTransaction({
    date: currentDay(3),
    description: "QA Market",
    amount: -100,
    kind: "expense",
    categoryId: ids.childOne,
    hash: "cd-current-1",
  });
  insertTransaction({
    date: currentDay(5),
    description: "QA Cafe",
    amount: -50,
    kind: "expense",
    categoryId: ids.childOne,
    needsReview: true,
    hash: "cd-current-2",
  });
  insertTransaction({
    date: currentDay(8),
    description: "QA Shop",
    amount: -45,
    kind: "expense",
    categoryId: ids.childTwo,
    hash: "cd-current-3",
  });
  insertTransaction({
    date: currentDay(7),
    description: "QA Leaf Store",
    amount: -80,
    kind: "expense",
    categoryId: ids.leaf,
    hash: "cd-current-4",
  });
  insertTransaction({
    date: currentDay(9),
    description: "QA Track Store",
    amount: -60,
    kind: "expense",
    categoryId: ids.tracking,
    hash: "cd-current-5",
  });
  insertTransaction({
    date: currentDay(10),
    description: "QA Own Child Store",
    amount: -50,
    kind: "expense",
    categoryId: ids.childThree,
    hash: "cd-current-6",
  });
  insertTransaction({
    date: currentDay(11),
    description: "QA Alloc Store",
    amount: -100,
    kind: "expense",
    categoryId: ids.allocLeaf,
    needsReview: true,
    owner: "shared",
    allocations: [{ categoryId: ids.allocLeaf, amountCents: 3000 }],
    tags: ["trip"],
    hash: "cd-current-7",
  });
  insertTransaction({
    date: currentDay(12),
    description: "QA Salary",
    amount: 500,
    kind: "income",
    categoryId: ids.income,
    hash: "cd-current-8",
  });

  insertTransaction({
    date: monthsAgo(1, 10),
    description: "QA Prev Store",
    amount: -60,
    kind: "expense",
    categoryId: ids.childOne,
    hash: "cd-prev-1",
  });
  insertTransaction({
    date: monthsAgo(1, 10),
    description: "QA Prev Shop",
    amount: -90,
    kind: "expense",
    categoryId: ids.childTwo,
    hash: "cd-prev-2",
  });
  insertTransaction({
    date: monthsAgo(1, 11),
    description: "QA Track Store",
    amount: -30,
    kind: "expense",
    categoryId: ids.tracking,
    hash: "cd-prev-3",
  });
  insertTransaction({
    date: monthsAgo(1, 12),
    description: "QA Own Prev Store",
    amount: -30,
    kind: "expense",
    categoryId: ids.childThree,
    hash: "cd-prev-4",
  });
  insertTransaction({
    date: monthsAgo(2, 12),
    description: "QA Old Shop",
    amount: -30,
    kind: "expense",
    categoryId: ids.childTwo,
    hash: "cd-old-1",
  });
}

function stripTimes(detail: CategoryDetail): CategoryDetail {
  const strip = <T extends { createdAt: string; updatedAt: string }>(row: T): T => ({
    ...row,
    createdAt: "",
    updatedAt: "",
  });
  return {
    ...detail,
    transactions: detail.transactions.map(strip),
    needsReviewTransactions: detail.needsReviewTransactions.map(strip),
  };
}

async function legacyDetail(id: number, query = ""): Promise<CategoryDetail> {
  const response = await legacyRoute.GET(
    new Request(`http://localhost/api/categories/${id}/detail${query}`, {
      headers: { "x-workspace-id": String(ws) },
    }),
    { params: Promise.resolve({ id: String(id) }) },
  );
  expect(response.status).toBe(200);
  return (await response.json()) as CategoryDetail;
}

describe("v3 category detail parity", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_cat_detail_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    legacyRoute = await import("@/app/api/categories/[id]/detail/route");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:category-detail-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy parent rollup detail", async () => {
    const expected = stripTimes(
      await legacyDetail(ids.rollupParent, `?from=${CURRENT_FROM}&to=${CURRENT_TO}`),
    );
    const actual = await getCategoryDetail(client, String(ws), ids.rollupParent, {
      from: CURRENT_FROM,
      to: CURRENT_TO,
    });
    expect(actual).not.toBeNull();
    expect(stripTimes(actual!)).toEqual(expected);
    expect(actual).toMatchObject({
      category: { id: ids.rollupParent, isParent: true, budgetMode: "budgeted" },
      spent: 195,
      budget: 340,
      budgetSource: "rollup",
      isAutoBudget: false,
      remaining: 145,
      transactionCount: 3,
      avgPerTransaction: 65,
      prevSpent: 150,
      vsLastMonth: 30,
      needsReviewCount: 1,
    });
    expect(actual!.vsTypical).toEqual({ typical: 60, percentDiff: 225 });
    expect(actual!.topMerchants).toEqual([
      { merchant: "QA Market", amount: 100, count: 1 },
      { merchant: "QA Cafe", amount: 50, count: 1 },
      { merchant: "QA Shop", amount: 45, count: 1 },
    ]);
    expect(actual!.children).toEqual([
      {
        id: ids.childOne,
        name: "QA Child One",
        color: expect.any(String),
        icon: "circle-dot",
        spent: 150,
        budget: 300,
        budgetMode: "budgeted",
        isAutoBudget: false,
        percentSpent: 50,
      },
      {
        id: ids.childTwo,
        name: "QA Child Two",
        color: expect.any(String),
        icon: "circle-dot",
        spent: 45,
        budget: 40,
        budgetMode: "budgeted",
        isAutoBudget: true,
        percentSpent: 112.5,
      },
    ]);
  });

  it("matches a parent that owns its budget", async () => {
    const expected = stripTimes(
      await legacyDetail(ids.ownParent, `?from=${CURRENT_FROM}&to=${CURRENT_TO}`),
    );
    const actual = await getCategoryDetail(client, String(ws), ids.ownParent, {
      from: CURRENT_FROM,
      to: CURRENT_TO,
    });
    expect(stripTimes(actual!)).toEqual(expected);
    expect(actual).toMatchObject({
      spent: 50,
      budget: 1000,
      budgetSource: "own",
      isAutoBudget: false,
      vsTypical: null,
      prevSpent: 30,
      children: [
        {
          id: ids.childThree,
          spent: 50,
          budget: 10,
          isAutoBudget: true,
          percentSpent: 500,
        },
      ],
    });
  });

  it("matches leaf, tracking, allocation and income categories", async () => {
    for (const key of ["leaf", "tracking", "allocLeaf", "income"] as const) {
      const id = ids[key];
      const expected = stripTimes(await legacyDetail(id, `?from=${CURRENT_FROM}&to=${CURRENT_TO}`));
      const actual = await getCategoryDetail(client, String(ws), id, {
        from: CURRENT_FROM,
        to: CURRENT_TO,
      });
      expect(stripTimes(actual!), key).toEqual(expected);
    }

    const leaf = (await getCategoryDetail(client, String(ws), ids.leaf, {
      from: CURRENT_FROM,
      to: CURRENT_TO,
    }))!;
    expect(leaf).toMatchObject({
      spent: 80,
      budget: 200,
      budgetSource: "leaf",
      isAutoBudget: false,
      vsTypical: null,
      remaining: 120,
      percentSpent: 40,
      transactionCount: 1,
      avgPerTransaction: 80,
      prevSpent: 0,
      vsLastMonth: null,
      topMerchants: [{ merchant: "QA Leaf Store", amount: 80, count: 1 }],
      children: null,
    });

    const tracking = (await getCategoryDetail(client, String(ws), ids.tracking, {
      from: CURRENT_FROM,
      to: CURRENT_TO,
    }))!;
    expect(tracking).toMatchObject({
      spent: 60,
      budget: 0,
      isAutoBudget: false,
      budgetSource: "leaf",
      vsTypical: { typical: 10, percentDiff: 500 },
      prevSpent: 30,
      vsLastMonth: 100,
    });

    const alloc = (await getCategoryDetail(client, String(ws), ids.allocLeaf, {
      from: CURRENT_FROM,
      to: CURRENT_TO,
    }))!;
    expect(alloc).toMatchObject({
      spent: 30,
      avgPerTransaction: 30,
      needsReviewCount: 1,
      topMerchants: [{ merchant: "QA Alloc Store", amount: 30, count: 1 }],
    });
    expect(alloc.transactions[0]).toMatchObject({
      description: "QA Alloc Store",
      chargedAmount: -100,
      owner: "shared",
      tags: ["trip"],
      categoryName: "QA Alloc Leaf",
      categoryColor: "#fedcba",
      needsReview: true,
      allocations: [{ categoryId: ids.allocLeaf, amount: 30 }],
    });

    const income = (await getCategoryDetail(client, String(ws), ids.income, {
      from: CURRENT_FROM,
      to: CURRENT_TO,
    }))!;
    expect(income).toMatchObject({
      spent: 0,
      budget: 0,
      transactionCount: 1,
      avgPerTransaction: 0,
      topMerchants: [],
      children: null,
    });
    expect(income.transactions[0]).toMatchObject({
      description: "QA Salary",
      kind: "income",
      chargedAmount: 500,
    });
  });

  it("uses the same default period as the legacy route", async () => {
    const expected = stripTimes(await legacyDetail(ids.rollupParent));
    const actual = await getCategoryDetail(client, String(ws), ids.rollupParent);
    expect(stripTimes(actual!)).toEqual(expected);
    expect(actual!.period).toEqual({ from: CURRENT_FROM, to: CURRENT_TO });
  });

  it("returns null for a missing category or foreign workspace", async () => {
    expect(await getCategoryDetail(client, String(ws), 999999)).toBeNull();
    expect(await getCategoryDetail(client, "999999", ids.rollupParent)).toBeNull();
    expect(await getCategoryDetail(client, String(ws), Number.NaN)).toBeNull();
  });
});
