import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { israelNoon } from "@/server/lib/date-utils";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

// L1: home payload query branches. The SQL reads the shared cash/spend views, so fixtures keep the
// money rules (charged sign, ILS currency, completed/excluded) realistic.

let pg: TestDatabase;
let home: typeof import("@/server/db/queries/home");
let seq = 0;
let workspaceSeq = 0;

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

async function addTxn(
  ws: number,
  runId: number,
  overrides: Partial<TxnFixture> = {},
): Promise<number> {
  const r = { ...txnDefaults(), ...overrides, dedup_hash: `h${++seq}` };
  const row = await pg.owner.get<{ id: number }>(
    `INSERT INTO transactions
       (workspace_id, sync_run_id, account_number, date, processed_date, original_amount,
        original_currency, charged_amount, charged_currency, description, type, status, provider,
        kind, is_excluded, needs_review, ai_confidence, category_source, category_id, owner,
        deleted_at, dedup_hash)
     VALUES ($1, $2, $3, $4::date, $5::date, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
             $17, $18, $19, $20, $21, $22)
     RETURNING id::int AS id`,
    [
      ws,
      runId,
      r.account_number,
      r.date,
      r.processed_date,
      r.original_amount,
      r.original_currency,
      r.charged_amount,
      r.charged_currency,
      r.description,
      r.type,
      r.status,
      r.provider,
      r.kind,
      r.is_excluded !== 0,
      r.needs_review !== 0,
      r.ai_confidence,
      r.category_source,
      r.category_id,
      r.owner,
      r.deleted_at,
      r.dedup_hash,
    ],
  );
  return row!.id;
}

async function addCategory(
  ws: number,
  name: string,
  overrides: {
    parentId?: number | null;
    icon?: string | null;
    kind?: string;
    needType?: string;
    color?: string;
  } = {},
): Promise<number> {
  const row = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, color, icon, kind, parent_id, need_type)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id::int AS id`,
    [
      ws,
      name,
      overrides.color ?? "#123456",
      overrides.icon ?? null,
      overrides.kind ?? "expense",
      overrides.parentId ?? null,
      overrides.needType ?? "want",
    ],
  );
  return row!.id;
}

async function newWorkspace(name: string): Promise<{ ws: number; runId: number }> {
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${++workspaceSeq}`;
  const ws = (await pg.owner.get<{ id: number }>(
    "INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::int AS id",
    [name, slug],
  ))!.id;
  const runId = (await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
       VALUES ($1, 'file', 'completed', '1970-01-01', '2026-01-01') RETURNING id::int AS id`,
    [ws],
  ))!.id;
  return { ws, runId };
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_home_branches");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  home = await import("@/server/db/queries/home");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("cash flow and trends", () => {
  it("computes cash flow from income and non-transfer spending", async () => {
    const { ws, runId } = await newWorkspace("Home cash flow");
    await addTxn(ws, runId, {
      date: "2026-01-05",
      kind: "income",
      flow_type: "income",
      charged_amount: 1000,
      original_amount: 1000,
    });
    await addTxn(ws, runId, {
      date: "2026-01-06",
      charged_amount: -300,
      original_amount: -300,
    });
    await addTxn(ws, runId, {
      date: "2026-01-07",
      kind: "transfer",
      flow_type: "transfer_internal",
      charged_amount: -500,
      original_amount: -500,
    });
    await addTxn(ws, runId, {
      date: "2026-01-08",
      charged_amount: -70,
      original_amount: -70,
      is_excluded: 1,
    });
    await addTxn(ws, runId, {
      date: "2026-01-09",
      charged_amount: -50,
      original_amount: -50,
      status: "pending",
    });
    await addTxn(ws, runId, {
      date: "2026-01-10",
      charged_amount: -40,
      original_amount: -40,
      deleted_at: "2026-01-11 00:00:00",
    });

    expect(await home.getCashFlow(ws, "2026-01-01", "2026-01-31")).toEqual({
      income: 1000,
      expenses: 300,
      net: 700,
    });
  });

  it("groups historical spend by month, fills gaps with zero and marks the current month", async () => {
    const { ws, runId } = await newWorkspace("Home trend");
    const now = israelNoon();
    const key = (offset: number) => {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    };
    const monthDate = (offset: number) => `${key(offset)}-15`;
    await addTxn(ws, runId, {
      date: monthDate(0),
      charged_amount: -100,
      original_amount: -100,
    });
    await addTxn(ws, runId, {
      date: monthDate(1),
      charged_amount: -50,
      original_amount: -50,
    });
    await addTxn(ws, runId, {
      date: monthDate(1),
      charged_amount: -0.1,
      original_amount: -0.1,
    });
    await addTxn(ws, runId, {
      date: monthDate(1),
      charged_amount: -0.2,
      original_amount: -0.2,
    });
    await addTxn(ws, runId, {
      date: monthDate(2),
      kind: "income",
      flow_type: "income",
      charged_amount: 900,
      original_amount: 900,
    });

    const trend = await home.getHistoricalTrend(ws, 4);
    expect(trend).toHaveLength(4);
    const byMonth = new Map(trend.map((point) => [point.month, point]));
    expect(byMonth.get(key(0))).toMatchObject({ total: 100, isCurrent: true });
    expect(byMonth.get(key(1))).toMatchObject({ total: 50.3, isCurrent: false });
    expect(byMonth.get(key(2))).toMatchObject({ total: 0, isCurrent: false });
    expect(trend.filter((point) => point.isCurrent)).toHaveLength(1);
  });
});

describe("recent transactions and review counts", () => {
  it("joins category details, filters transfers/excluded/pending and applies the limit", async () => {
    const { ws, runId } = await newWorkspace("Home recent");
    const need = await addCategory(ws, "Home Need", { needType: "need", icon: "home" });
    const incomeCat = await addCategory(ws, "Home Income", { kind: "income" });
    await addTxn(ws, runId, {
      date: "2026-12-01",
      description: "Older",
      category_id: need,
      charged_amount: -10,
      original_amount: -10,
    });
    await addTxn(ws, runId, {
      date: "2026-12-02",
      description: "Newer expense",
      category_id: need,
      charged_amount: -20,
      original_amount: -20,
    });
    await addTxn(ws, runId, {
      date: "2026-12-03",
      description: "Newer income",
      kind: "income",
      flow_type: "income",
      category_id: incomeCat,
      charged_amount: 30,
      original_amount: 30,
    });
    await addTxn(ws, runId, {
      date: "2026-12-04",
      description: "Transfer",
      kind: "transfer",
      flow_type: "transfer_internal",
      charged_amount: -40,
      original_amount: -40,
    });
    await addTxn(ws, runId, {
      date: "2026-12-05",
      description: "Excluded",
      is_excluded: 1,
      charged_amount: -50,
      original_amount: -50,
    });
    await addTxn(ws, runId, {
      date: "2026-12-06",
      description: "Pending",
      status: "pending",
      charged_amount: -60,
      original_amount: -60,
    });

    const recent = await home.getRecentTransactionsForHome(ws, 2);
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

  it("counts uncategorized, low-confidence and flagged rows", async () => {
    const { ws, runId } = await newWorkspace("Home attention");
    const cat = await addCategory(ws, "Attention category");
    await addTxn(ws, runId, { description: "Uncategorized" });
    await addTxn(ws, runId, { description: "Categorized", category_id: cat });
    await addTxn(ws, runId, {
      description: "Income uncategorized",
      kind: "income",
      flow_type: "income",
      charged_amount: 10,
      original_amount: 10,
    });
    await addTxn(ws, runId, { description: "Excluded uncategorized", is_excluded: 1 });
    await addTxn(ws, runId, {
      description: "Low confidence",
      ai_confidence: 3,
      category_source: "ai",
      category_id: cat,
    });
    await addTxn(ws, runId, {
      description: "High confidence",
      ai_confidence: 5,
      category_source: "ai",
      category_id: cat,
    });
    await addTxn(ws, runId, {
      description: "User confidence",
      ai_confidence: 2,
      category_source: "user",
      category_id: cat,
    });
    await addTxn(ws, runId, {
      description: "Excluded low confidence",
      ai_confidence: 2,
      category_source: "ai",
      category_id: cat,
      is_excluded: 1,
    });
    await addTxn(ws, runId, { description: "Flagged", needs_review: 1, category_id: cat });
    await addTxn(ws, runId, {
      description: "Excluded flagged",
      needs_review: 1,
      category_id: cat,
      is_excluded: 1,
    });

    expect(await home.getNeedsAttentionCounts(ws)).toEqual({
      uncategorized: 1,
      lowConfidence: 1,
      flagged: 1,
    });
  });
});

describe("bank health", () => {
  it("reports never/error/ok/stale, latest runs, labels and drift", async () => {
    const { ws } = await newWorkspace("Home bank health");
    const addCred = async (provider: string, label: string) =>
      (await pg.owner.get<{ id: number }>(
        `INSERT INTO bank_credentials
             (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
           VALUES ($1, $2, $3, '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea) RETURNING id::int AS id`,
        [ws, provider, label],
      ))!.id;
    const credA = await addCred("hapoalim", "A");
    const credB = await addCred("hapoalim", "B");
    const credMax = await addCred("max", "MAX");
    const credUnknown = await addCred("weird", "Weird");
    const credNull = await addCred("hapoalim", "C");
    const credFailed = await addCred("hapoalim", "D");

    const run = async (
      provider: string,
      startedAt: string,
      completedAt: string | null,
      status: string,
      error: string | null,
      credentialId: number,
    ) =>
      pg.owner.query(
        `INSERT INTO sync_runs
           (workspace_id, provider, started_at, completed_at, status, error_message, scrape_from_date, credential_id)
         VALUES ($1, $2, $3::timestamp, $4::timestamp, $5, $6, '2026-01-01', $7)`,
        [ws, provider, startedAt, completedAt, status, error, credentialId],
      );
    const fresh = new Date().toISOString().slice(0, 19).replace("T", " ");
    const stale = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");
    await run("hapoalim", "2026-12-01 00:00:00", stale, "failed", "old failure", credA);
    await run("hapoalim", "2026-12-02 00:00:00", fresh, "completed", null, credA);
    await run("hapoalim", "2026-12-02 00:00:00", fresh, "completed", null, credB);
    await run("max", "2026-12-01 00:00:00", stale, "completed", null, credMax);
    await run("hapoalim", "2026-12-03 00:00:00", null, "completed", null, credNull);
    await run("hapoalim", "2026-12-04 00:00:00", fresh, "failed", "boom", credFailed);

    await pg.owner.query(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, drift)
       VALUES ($1, 'hapoalim', '1111', 100, 2), ($1, 'hapoalim', '2222', 200, -5),
              ($1, 'max', '3333', 300, 0.5)`,
      [ws],
    );

    const health = await home.getBankHealth(ws);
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
  it("rolls spend and budgets to parents, preferring an explicit parent budget", async () => {
    const { ws, runId } = await newWorkspace("Home snapshot");
    const parent = await addCategory(ws, "Snapshot parent");
    const child = await addCategory(ws, "Snapshot child", { parentId: parent });
    const childTwo = await addCategory(ws, "Snapshot child two", { parentId: parent });
    const leaf = await addCategory(ws, "Snapshot leaf");
    const parentNoBudget = await addCategory(ws, "Snapshot parent two");
    const childNoParentBudget = await addCategory(ws, "Snapshot child three", {
      parentId: parentNoBudget,
    });
    const budget = async (categoryId: number, monthlyAmount: number) =>
      pg.owner.query(
        "INSERT INTO budgets (workspace_id, category_id, monthly_amount) VALUES ($1, $2, $3)",
        [ws, categoryId, monthlyAmount],
      );
    await budget(parent, 1000);
    await budget(child, 300);
    await budget(childTwo, 400);
    await budget(leaf, 200);
    await budget(childNoParentBudget, 100);

    await addTxn(ws, runId, { date: "2026-12-01", category_id: parent, charged_amount: -100 });
    await addTxn(ws, runId, { date: "2026-12-02", category_id: child, charged_amount: -300 });
    await addTxn(ws, runId, { date: "2026-12-03", category_id: childTwo, charged_amount: -200 });
    await addTxn(ws, runId, { date: "2026-12-04", category_id: leaf, charged_amount: -50 });
    await addTxn(ws, runId, {
      date: "2026-12-05",
      category_id: childNoParentBudget,
      charged_amount: -25,
    });

    const snapshot = await home.getCategorySnapshot(ws, "2026-12-01", "2026-12-31", 10);
    const byId = new Map(snapshot.map((item) => [item.categoryId, item]));
    expect(byId.get(parent)).toMatchObject({ spent: 600, budget: 1000, percentSpent: 60 });
    expect(byId.get(leaf)).toMatchObject({ spent: 50, budget: 200, percentSpent: 25 });
    expect(byId.get(parentNoBudget)).toMatchObject({ spent: 25, budget: 100, percentSpent: 25 });
    expect(snapshot[0].categoryId).toBe(parent);
    expect(await home.getCategorySnapshot(ws, "2026-12-01", "2026-12-31", 1)).toHaveLength(1);

    const other = await newWorkspace("Home snapshot ghost");
    const ghost = await addCategory(other.ws, "Ghost");
    await addTxn(ws, runId, {
      date: "2026-12-06",
      category_id: ghost,
      charged_amount: -10,
      description: "Orphan spend",
    });
    const orphanParent = await addCategory(ws, "Snapshot orphan parent", {
      parentId: ghost,
      color: "#000000",
      needType: "want",
    });
    await addTxn(ws, runId, {
      date: "2026-12-06",
      category_id: orphanParent,
      charged_amount: -11,
      description: "Orphan parent spend",
    });

    const withOrphans = await home.getCategorySnapshot(ws, "2026-12-01", "2026-12-31", 10);
    expect(withOrphans.map((item) => item.categoryId).sort()).toEqual(
      snapshot.map((item) => item.categoryId).sort(),
    );
  });

  it("adds icons, monthly trends and top merchants, reusing or computing the snapshot", async () => {
    const { ws, runId } = await newWorkspace("Home scroll");
    const parent = await addCategory(ws, "Scroll parent", { icon: "home" });
    const child = await addCategory(ws, "Scroll child", { parentId: parent });
    const leaf = await addCategory(ws, "Scroll leaf");
    await addTxn(ws, runId, {
      date: "2026-10-05",
      category_id: child,
      description: "October",
      charged_amount: -100,
    });
    await addTxn(ws, runId, {
      date: "2026-11-05",
      category_id: child,
      description: "November",
      charged_amount: -200,
    });
    await addTxn(ws, runId, {
      date: "2026-12-01",
      category_id: parent,
      description: "Alpha",
      charged_amount: -100,
    });
    await addTxn(ws, runId, {
      date: "2026-12-02",
      category_id: child,
      description: "Beta",
      charged_amount: -30,
    });
    await addTxn(ws, runId, {
      date: "2026-12-03",
      category_id: child,
      description: "Gamma",
      charged_amount: -20,
    });
    await addTxn(ws, runId, {
      date: "2026-12-04",
      category_id: child,
      description: "Delta",
      charged_amount: -10,
    });
    await addTxn(ws, runId, {
      date: "2026-12-05",
      category_id: leaf,
      description: "Leaf",
      charged_amount: -50,
    });

    const explicit = await home.getCategoryScroll(ws, "2026-12-01", "2026-12-31", 3, [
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

    const computed = await home.getCategoryScroll(ws, "2026-12-01", "2026-12-31", 3);
    expect(computed.map((item) => item.categoryId).sort()).toEqual([parent, leaf].sort());
  });
});

describe("first-paint financial data", () => {
  it("is false for an empty workspace and true once a transaction exists", async () => {
    const { ws, runId } = await newWorkspace("Home first paint");
    expect(await home.hasFinancialData(ws)).toBe(false);
    await addTxn(ws, runId, { date: "2026-12-05", description: "First" });
    expect(await home.hasFinancialData(ws)).toBe(true);
  });
});
