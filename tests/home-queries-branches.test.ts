import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { israelNoon } from "@/server/lib/date-utils";

// L1: home payload query branches. The SQL reads the shared cash/spend views, so fixtures keep the
// money rules (charged sign, ILS currency, completed/excluded) realistic.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-home-branches-"));

let home: typeof import("@/server/db/queries/home");
let workspaces: typeof import("@/server/db/queries/workspaces");
let getDb: typeof import("@/server/db").getDb;

let seq = 0;

interface TxnFixture {
  account_number: string;
  date: string;
  processed_date: string;
  original_amount: number;
  original_currency: string;
  charged_amount: number;
  charged_currency: string;
  description: string;
  type: string;
  status: string;
  provider: string;
  kind: string;
  flow_type: string;
  is_excluded: number;
  needs_review: number;
  ai_confidence: number | null;
  category_source: string | null;
  category_id: number | null;
  owner: string | null;
  deleted_at: string | null;
  dedup_hash: string;
  dedup_sequence: number;
}

const txnDefaults = (): TxnFixture => ({
  account_number: "1001",
  date: "2026-12-05",
  processed_date: "2026-12-05",
  original_amount: -100,
  original_currency: "ILS",
  charged_amount: -100,
  charged_currency: "ILS",
  description: "Shop",
  type: "normal",
  status: "completed",
  provider: "hapoalim",
  kind: "expense",
  flow_type: "expense",
  is_excluded: 0,
  needs_review: 0,
  ai_confidence: null,
  category_source: null,
  category_id: null,
  owner: null,
  deleted_at: null,
  dedup_hash: "",
  dedup_sequence: 0,
});

function addTxn(ws: number, runId: number, overrides: Partial<TxnFixture> = {}): number {
  const row = { ...txnDefaults(), ...overrides, dedup_hash: `h${++seq}` };
  const columns = Object.keys(row) as (keyof TxnFixture)[];
  return Number(
    getDb()
      .prepare(
        `INSERT INTO transactions (workspace_id, sync_run_id, ${columns.join(", ")})
         VALUES (?, ?, ${columns.map(() => "?").join(", ")})`,
      )
      .run(ws, runId, ...columns.map((column) => row[column])).lastInsertRowid,
  );
}

function addCategory(
  ws: number,
  name: string,
  overrides: {
    parentId?: number | null;
    icon?: string | null;
    kind?: string;
    needType?: string;
    color?: string;
  } = {},
): number {
  return Number(
    getDb()
      .prepare(
        `INSERT INTO categories (workspace_id, name, color, icon, kind, parent_id, need_type)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        ws,
        name,
        overrides.color ?? "#123456",
        overrides.icon ?? null,
        overrides.kind ?? "expense",
        overrides.parentId ?? null,
        overrides.needType ?? "want",
      ).lastInsertRowid,
  );
}

function newWorkspace(name: string): { ws: number; runId: number } {
  const ws = workspaces.createWorkspace(name).id;
  const runId = Number(
    getDb()
      .prepare(
        "INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at) VALUES (?, 'file', 'completed', '1970-01-01', '2026-01-01')",
      )
      .run(ws).lastInsertRowid,
  );
  return { ws, runId };
}

beforeAll(async () => {
  getDb = (await import("@/server/db")).getDb;
  getDb();
  home = await import("@/server/db/queries/home");
  workspaces = await import("@/server/db/queries/workspaces");
});

describe("cash flow and trends", () => {
  it("computes cash flow from income and non-transfer spending", () => {
    const { ws, runId } = newWorkspace("Home cash flow");
    addTxn(ws, runId, {
      date: "2026-01-05",
      kind: "income",
      flow_type: "income",
      charged_amount: 1000,
      original_amount: 1000,
    });
    addTxn(ws, runId, { date: "2026-01-06", charged_amount: -300, original_amount: -300 });
    addTxn(ws, runId, {
      date: "2026-01-07",
      kind: "transfer",
      flow_type: "transfer_internal",
      charged_amount: -500,
      original_amount: -500,
    });
    addTxn(ws, runId, {
      date: "2026-01-08",
      charged_amount: -70,
      original_amount: -70,
      is_excluded: 1,
    });
    addTxn(ws, runId, {
      date: "2026-01-09",
      charged_amount: -50,
      original_amount: -50,
      status: "pending",
    });
    addTxn(ws, runId, {
      date: "2026-01-10",
      charged_amount: -40,
      original_amount: -40,
      deleted_at: "2026-01-11 00:00:00",
    });

    expect(home.getCashFlow(ws, "2026-01-01", "2026-01-31")).toEqual({
      income: 1000,
      expenses: 300,
      net: 700,
    });
  });

  it("groups historical spend by month, fills gaps with zero and marks the current month", () => {
    const { ws, runId } = newWorkspace("Home trend");
    const now = israelNoon();
    const key = (offset: number) => {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    };
    const monthDate = (offset: number) => `${key(offset)}-15`;
    addTxn(ws, runId, { date: monthDate(0), charged_amount: -100, original_amount: -100 });
    addTxn(ws, runId, { date: monthDate(1), charged_amount: -50, original_amount: -50 });
    addTxn(ws, runId, {
      date: monthDate(1),
      charged_amount: -0.1,
      original_amount: -0.1,
    });
    addTxn(ws, runId, {
      date: monthDate(1),
      charged_amount: -0.2,
      original_amount: -0.2,
    });
    addTxn(ws, runId, {
      date: monthDate(2),
      kind: "income",
      flow_type: "income",
      charged_amount: 900,
      original_amount: 900,
    });

    const trend = home.getHistoricalTrend(ws, 4);
    expect(trend).toHaveLength(4);
    const byMonth = new Map(trend.map((point) => [point.month, point]));
    expect(byMonth.get(key(0))).toMatchObject({ total: 100, isCurrent: true });
    expect(byMonth.get(key(1))).toMatchObject({ total: 50.3, isCurrent: false });
    expect(byMonth.get(key(2))).toMatchObject({ total: 0, isCurrent: false });
    expect(trend.filter((point) => point.isCurrent)).toHaveLength(1);
  });
});

describe("recent transactions and review counts", () => {
  it("joins category details, filters transfers/excluded/pending and applies the limit", () => {
    const { ws, runId } = newWorkspace("Home recent");
    const need = addCategory(ws, "Home Need", { needType: "need", icon: "home" });
    const incomeCat = addCategory(ws, "Home Income", { kind: "income" });
    addTxn(ws, runId, {
      date: "2026-12-01",
      description: "Older",
      category_id: need,
      charged_amount: -10,
      original_amount: -10,
    });
    addTxn(ws, runId, {
      date: "2026-12-02",
      description: "Newer expense",
      category_id: need,
      charged_amount: -20,
      original_amount: -20,
    });
    addTxn(ws, runId, {
      date: "2026-12-03",
      description: "Newer income",
      kind: "income",
      flow_type: "income",
      category_id: incomeCat,
      charged_amount: 30,
      original_amount: 30,
    });
    addTxn(ws, runId, {
      date: "2026-12-04",
      description: "Transfer",
      kind: "transfer",
      flow_type: "transfer_internal",
      charged_amount: -40,
      original_amount: -40,
    });
    addTxn(ws, runId, {
      date: "2026-12-05",
      description: "Excluded",
      is_excluded: 1,
      charged_amount: -50,
      original_amount: -50,
    });
    addTxn(ws, runId, {
      date: "2026-12-06",
      description: "Pending",
      status: "pending",
      charged_amount: -60,
      original_amount: -60,
    });

    const recent = home.getRecentTransactionsForHome(ws, 2);
    expect(recent.map((t) => t.description)).toEqual(["Newer income", "Newer expense"]);
    expect(recent[0]).toMatchObject({
      kind: "income",
      categoryName: "Home Income",
      needType: null,
    });
    expect(recent[1]).toMatchObject({
      kind: "expense",
      categoryName: "Home Need",
      categoryIcon: "home",
      needType: "need",
    });
  });

  it("counts uncategorized, low-confidence and flagged rows", () => {
    const { ws, runId } = newWorkspace("Home attention");
    const cat = addCategory(ws, "Attention category");
    addTxn(ws, runId, { description: "Uncategorized" });
    addTxn(ws, runId, { description: "Categorized", category_id: cat });
    addTxn(ws, runId, {
      description: "Income uncategorized",
      kind: "income",
      flow_type: "income",
      charged_amount: 10,
      original_amount: 10,
    });
    addTxn(ws, runId, { description: "Excluded uncategorized", is_excluded: 1 });
    addTxn(ws, runId, {
      description: "Low confidence",
      ai_confidence: 3,
      category_source: "ai",
      category_id: cat,
    });
    addTxn(ws, runId, {
      description: "High confidence",
      ai_confidence: 5,
      category_source: "ai",
      category_id: cat,
    });
    addTxn(ws, runId, {
      description: "User confidence",
      ai_confidence: 2,
      category_source: "user",
      category_id: cat,
    });
    addTxn(ws, runId, {
      description: "Excluded low confidence",
      ai_confidence: 2,
      category_source: "ai",
      category_id: cat,
      is_excluded: 1,
    });
    addTxn(ws, runId, { description: "Flagged", needs_review: 1, category_id: cat });
    addTxn(ws, runId, {
      description: "Excluded flagged",
      needs_review: 1,
      category_id: cat,
      is_excluded: 1,
    });

    expect(home.getNeedsAttentionCounts(ws)).toEqual({
      uncategorized: 1,
      lowConfidence: 1,
      flagged: 1,
    });
  });
});

describe("bank health", () => {
  it("reports never/error/ok/stale, latest runs, labels and drift", () => {
    const { ws } = newWorkspace("Home bank health");
    const db = getDb();
    const credential = db.prepare(
      `INSERT INTO bank_credentials
         (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const credA = Number(
      credential.run(ws, "hapoalim", "A", Buffer.from("x"), Buffer.from("i"), Buffer.from("t"))
        .lastInsertRowid,
    );
    const credB = Number(
      credential.run(ws, "hapoalim", "B", Buffer.from("x"), Buffer.from("i"), Buffer.from("t"))
        .lastInsertRowid,
    );
    const credMax = Number(
      credential.run(ws, "max", "MAX", Buffer.from("x"), Buffer.from("i"), Buffer.from("t"))
        .lastInsertRowid,
    );
    const credUnknown = Number(
      credential.run(ws, "weird", "Weird", Buffer.from("x"), Buffer.from("i"), Buffer.from("t"))
        .lastInsertRowid,
    );
    const credNull = Number(
      credential.run(ws, "hapoalim", "C", Buffer.from("x"), Buffer.from("i"), Buffer.from("t"))
        .lastInsertRowid,
    );
    const credFailed = Number(
      credential.run(ws, "hapoalim", "D", Buffer.from("x"), Buffer.from("i"), Buffer.from("t"))
        .lastInsertRowid,
    );

    const run = db.prepare(
      `INSERT INTO sync_runs
         (workspace_id, provider, started_at, completed_at, status, error_message, scrape_from_date, credential_id)
       VALUES (?, ?, ?, ?, ?, ?, '2026-01-01', ?)`,
    );
    const fresh = new Date().toISOString().slice(0, 19).replace("T", " ");
    const stale = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");
    run.run(ws, "hapoalim", "2026-12-01 00:00:00", stale, "failed", "old failure", credA);
    run.run(ws, "hapoalim", "2026-12-02 00:00:00", fresh, "completed", null, credA);
    run.run(ws, "hapoalim", "2026-12-02 00:00:00", fresh, "completed", null, credB);
    run.run(ws, "max", "2026-12-01 00:00:00", stale, "completed", null, credMax);
    run.run(ws, "hapoalim", "2026-12-03 00:00:00", null, "completed", null, credNull);
    run.run(ws, "hapoalim", "2026-12-04 00:00:00", fresh, "failed", "boom", credFailed);

    const balance = db.prepare(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, drift)
       VALUES (?, ?, ?, ?, ?)`,
    );
    balance.run(ws, "hapoalim", "1111", 100, 2);
    balance.run(ws, "hapoalim", "2222", 200, -5);
    balance.run(ws, "max", "3333", 300, 0.5);

    const health = home.getBankHealth(ws);
    const byId = new Map(health.map((item) => [item.id, item]));
    expect(byId.get(credA)).toMatchObject({
      status: "ok",
      providerName: "Bank Hapoalim",
      label: "A",
      drift: -5,
      errorMessage: null,
    });
    expect(byId.get(credB)).toMatchObject({ status: "ok", label: "B", drift: -5 });
    expect(byId.get(credMax)).toMatchObject({
      status: "stale",
      providerName: "Max",
      label: null,
      drift: null,
    });
    expect(byId.get(credUnknown)).toMatchObject({
      status: "never",
      providerName: "weird",
      lastSyncAt: null,
    });
    expect(byId.get(credNull)).toMatchObject({ status: "never", lastSyncAt: null });
    expect(byId.get(credFailed)).toMatchObject({
      status: "error",
      errorMessage: "boom",
      lastSyncAt: fresh,
    });
  });
});

describe("category snapshot and scroll", () => {
  it("rolls spend and budgets to parents, preferring an explicit parent budget", () => {
    const { ws, runId } = newWorkspace("Home snapshot");
    const parent = addCategory(ws, "Snapshot parent");
    const child = addCategory(ws, "Snapshot child", { parentId: parent });
    const childTwo = addCategory(ws, "Snapshot child two", { parentId: parent });
    const leaf = addCategory(ws, "Snapshot leaf");
    const parentNoBudget = addCategory(ws, "Snapshot parent two");
    const childNoParentBudget = addCategory(ws, "Snapshot child three", {
      parentId: parentNoBudget,
    });
    const budget = getDb().prepare(
      "INSERT INTO budgets (workspace_id, category_id, monthly_amount) VALUES (?, ?, ?)",
    );
    budget.run(ws, parent, 1000);
    budget.run(ws, child, 300);
    budget.run(ws, childTwo, 400);
    budget.run(ws, leaf, 200);
    budget.run(ws, childNoParentBudget, 100);

    addTxn(ws, runId, { date: "2026-12-01", category_id: parent, charged_amount: -100 });
    addTxn(ws, runId, { date: "2026-12-02", category_id: child, charged_amount: -300 });
    addTxn(ws, runId, { date: "2026-12-03", category_id: childTwo, charged_amount: -200 });
    addTxn(ws, runId, { date: "2026-12-04", category_id: leaf, charged_amount: -50 });
    addTxn(ws, runId, {
      date: "2026-12-05",
      category_id: childNoParentBudget,
      charged_amount: -25,
    });

    const snapshot = home.getCategorySnapshot(ws, "2026-12-01", "2026-12-31", 10);
    const byId = new Map(snapshot.map((item) => [item.categoryId, item]));
    expect(byId.get(parent)).toMatchObject({ spent: 600, budget: 1000, percentSpent: 60 });
    expect(byId.get(leaf)).toMatchObject({ spent: 50, budget: 200, percentSpent: 25 });
    expect(byId.get(parentNoBudget)).toMatchObject({ spent: 25, budget: 100, percentSpent: 25 });
    expect(snapshot[0].categoryId).toBe(parent);
    expect(home.getCategorySnapshot(ws, "2026-12-01", "2026-12-31", 1)).toHaveLength(1);

    const db = getDb();
    db.pragma("foreign_keys = OFF");
    try {
      addTxn(ws, runId, {
        date: "2026-12-06",
        category_id: 999_999,
        charged_amount: -10,
        description: "Orphan spend",
      });
      const orphanParent = Number(
        db
          .prepare(
            `INSERT INTO categories (workspace_id, name, color, icon, kind, parent_id, need_type)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(ws, "Snapshot orphan parent", "#000000", null, "expense", 999_999, "want")
          .lastInsertRowid,
      );
      addTxn(ws, runId, {
        date: "2026-12-06",
        category_id: orphanParent,
        charged_amount: -11,
        description: "Orphan parent spend",
      });
    } finally {
      db.pragma("foreign_keys = ON");
    }

    const withOrphans = home.getCategorySnapshot(ws, "2026-12-01", "2026-12-31", 10);
    expect(withOrphans.map((item) => item.categoryId).sort()).toEqual(
      snapshot.map((item) => item.categoryId).sort(),
    );
  });

  it("adds icons, monthly trends and top merchants, reusing or computing the snapshot", () => {
    const { ws, runId } = newWorkspace("Home scroll");
    const parent = addCategory(ws, "Scroll parent", { icon: "home" });
    const child = addCategory(ws, "Scroll child", { parentId: parent });
    const leaf = addCategory(ws, "Scroll leaf");
    addTxn(ws, runId, {
      date: "2026-10-05",
      category_id: child,
      description: "October",
      charged_amount: -100,
    });
    addTxn(ws, runId, {
      date: "2026-11-05",
      category_id: child,
      description: "November",
      charged_amount: -200,
    });
    addTxn(ws, runId, {
      date: "2026-12-01",
      category_id: parent,
      description: "Alpha",
      charged_amount: -100,
    });
    addTxn(ws, runId, {
      date: "2026-12-02",
      category_id: child,
      description: "Beta",
      charged_amount: -30,
    });
    addTxn(ws, runId, {
      date: "2026-12-03",
      category_id: child,
      description: "Gamma",
      charged_amount: -20,
    });
    addTxn(ws, runId, {
      date: "2026-12-04",
      category_id: child,
      description: "Delta",
      charged_amount: -10,
    });
    addTxn(ws, runId, {
      date: "2026-12-05",
      category_id: leaf,
      description: "Leaf",
      charged_amount: -50,
    });

    const explicit = home.getCategoryScroll(ws, "2026-12-01", "2026-12-31", 3, [
      {
        categoryId: parent,
        name: "Scroll parent",
        color: "#123456",
        spent: 300,
        budget: 0,
        percentSpent: 0,
      },
      {
        categoryId: leaf,
        name: "Scroll leaf",
        color: "#123456",
        spent: 50,
        budget: 0,
        percentSpent: 0,
      },
    ]);
    const block = explicit.find((item) => item.categoryId === parent)!;
    const leafBlock = explicit.find((item) => item.categoryId === leaf)!;
    expect(block.icon).toBe("home");
    expect(block.trend).toEqual([100, 200, 160]);
    expect(block.topMerchants).toEqual([
      { merchant: "Alpha", amount: 100 },
      { merchant: "Beta", amount: 30 },
      { merchant: "Gamma", amount: 20 },
    ]);
    expect(leafBlock.icon).toBeNull();
    expect(leafBlock.trend).toEqual([0, 0, 50]);

    const computed = home.getCategoryScroll(ws, "2026-12-01", "2026-12-31", 3);
    expect(computed.map((item) => item.categoryId).sort()).toEqual([parent, leaf].sort());
  });
});

describe("first-paint financial data", () => {
  it("is false for an empty workspace and true once a transaction exists", () => {
    const { ws, runId } = newWorkspace("Home first paint");
    expect(home.hasFinancialData(ws)).toBe(false);
    addTxn(ws, runId, { date: "2026-12-05", description: "First" });
    expect(home.hasFinancialData(ws)).toBe(true);
  });
});
