import { afterAll, beforeAll, describe, expect, it } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import type { DupRow } from "@/server/finance/reconcile";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

const ws = 1;
let pg: TestDatabase;
let mod: typeof import("@/server/finance/reconcile");

const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const txn = (
  accountNumber: string,
  description: string,
  chargedAmount: number,
  date: string,
  status: "completed" | "pending" = "completed",
) => ({
  accountNumber,
  description,
  chargedAmount,
  date,
  status,
});
const id = async (description: string, status = "completed") => {
  const row = await pg.owner.get<{ id: number }>(
    "SELECT id::int AS id FROM transactions WHERE workspace_id=$1 AND description=$2 AND status=$3",
    [ws, description, status],
  );
  return row!.id;
};

beforeAll(async () => {
  pg = await createTestDatabase("penny_reconcile");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  mod = await import("@/server/finance/reconcile");
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Reconcile', 'reconcile')",
  );
  const category = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES (1, 'Food', '#fff', 'expense') RETURNING id::int AS id`,
  );
  void category;
  const cred = (await pg.owner.get<{ id: number }>(
    `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES (1, 'max', 'max', '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea) RETURNING id::int AS id`,
  ))!.id;
  const run = async (scrapeFrom: string) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, status, scrape_from_date)
         VALUES (1, 'max', $1, $2::date, 'completed', $2::date) RETURNING id::int AS id`,
      [cred, scrapeFrom],
    ))!.id;
  let seq = 0;
  const insert = async (syncRunId: number, rows: ReturnType<typeof txn>[]) => {
    for (const r of rows)
      await pg.owner.query(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            credential_id, dedup_hash, kind)
         VALUES (1, $1, $2::date, $2::date, $3, 'ILS', $3, 'ILS', $4, 'normal', $5, 'max', $6, $7, $8, 'expense')`,
        [
          r.accountNumber,
          r.date,
          r.chargedAmount,
          r.description,
          r.status,
          syncRunId,
          cred,
          `reconcile-${++seq}`,
        ],
      );
  };
  await insert(await run(day(-5)), [
    txn("C1", "ארומה תל אביב", -42, day(-5), "pending"),
    txn("C1", "סופר פארם", -80, day(-40), "pending"),
    txn("C1", "קפה", -12, day(-2)),
    txn("C1", "קפה", -12, day(-2)),
  ]);
  await insert(await run(day(-1)), [
    txn("C1", "ארומה תל אביב", -45, day(-4)),
    txn("C1", "נטפליקס", -50, day(-3)),
  ]);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
  fs.rmSync(process.env.PENNY_DATA_DIR ?? "", { recursive: true, force: true });
  delete process.env.PENNY_DATA_DIR;
});

describe("findDuplicatePairs", () => {
  const row = (p: Partial<DupRow>): DupRow => ({
    id: 1,
    account: "A",
    currency: "ILS",
    amount: -100,
    date: "2026-01-10",
    status: "completed",
    provider: "max",
    syncRunId: 1,
    description: "שופרסל",
    ...p,
  });

  it("pairs a pending charge with its booked version and keeps the booked one", () => {
    const pairs = mod.findDuplicatePairs(
      [
        row({ id: 1, status: "pending", amount: -95 }),
        row({ id: 2, date: "2026-01-12", syncRunId: 2 }),
      ],
      new Set(),
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0].keepId).toBe(2);
  });

  it("keeps the bank row over a file import, and skips same-sync twins, far dates, other accounts and dismissed pairs", () => {
    const file = row({ id: 3, provider: "file", syncRunId: 9 });
    expect(mod.findDuplicatePairs([row({ id: 4 }), file], new Set())[0].keepId).toBe(4);
    expect(mod.findDuplicatePairs([row({ id: 1 }), row({ id: 2 })], new Set())).toEqual([]);
    expect(
      mod.findDuplicatePairs(
        [row({ id: 1 }), row({ id: 2, syncRunId: 2, date: "2026-01-20" })],
        new Set(),
      ),
    ).toEqual([]);
    expect(
      mod.findDuplicatePairs(
        [row({ id: 1 }), row({ id: 2, syncRunId: 2, account: "B" })],
        new Set(),
      ),
    ).toEqual([]);
    expect(
      mod.findDuplicatePairs([row({ id: 1 }), row({ id: 2, syncRunId: 2 })], new Set(["1-2"])),
    ).toEqual([]);
  });

  it("needs the same merchant when the amounts only nearly match", () => {
    expect(
      mod.findDuplicatePairs(
        [
          row({ id: 1, status: "pending", amount: -95 }),
          row({ id: 2, syncRunId: 2, description: "רמי לוי" }),
        ],
        new Set(),
      ),
    ).toEqual([]);
  });
});

describe("reconcile actions", () => {
  it("finds the pending/booked pair in the database, not the two coffees from one sync", async () => {
    const r = mod.createReconcile(pg.owner, ws);
    const pairs = await r.pairs();
    expect(pairs).toHaveLength(1);
    expect(pairs[0].keepId).toBe(await id("ארומה תל אביב"));
  });

  it("merges: carries the category and tags over, hides the extra row, and undo restores both", async () => {
    const r = mod.createReconcile(pg.owner, ws);
    const keep = await id("ארומה תל אביב");
    const drop = await id("ארומה תל אביב", "pending");
    const cat = (await pg.owner.get<{ id: number }>(
      "SELECT id::int AS id FROM categories WHERE workspace_id=$1 LIMIT 1",
      [ws],
    ))!.id;
    await pg.owner.query(
      "UPDATE transactions SET category_id=$1, category_source='user' WHERE id=$2",
      [cat, drop],
    );
    await pg.owner.query(
      "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES ($1, $2, 'trip')",
      [ws, drop],
    );

    const { undoToken } = await r.merge(keep, drop);
    const kept = await pg.owner.get<{ category_id: number | null }>(
      "SELECT category_id::int AS category_id FROM transactions WHERE id=$1",
      [keep],
    );
    expect(kept!.category_id).toBe(cat);
    expect(
      await pg.owner.all("SELECT tag FROM transaction_tags WHERE transaction_id=$1", [keep]),
    ).toEqual([{ tag: "trip" }]);
    const dropped = await pg.owner.get<{ is_excluded: boolean }>(
      "SELECT is_excluded FROM transactions WHERE id=$1",
      [drop],
    );
    expect(dropped!.is_excluded).toBe(true);
    expect(await r.pairs()).toHaveLength(0);

    await r.undo(undoToken);
    const restored = await pg.owner.get<{ category_id: number | null }>(
      "SELECT category_id::int AS category_id FROM transactions WHERE id=$1",
      [keep],
    );
    expect(restored!.category_id).toBeNull();
    expect(
      await pg.owner.all("SELECT tag FROM transaction_tags WHERE transaction_id=$1", [keep]),
    ).toEqual([]);
    expect(
      (await pg.owner.get<{ is_excluded: boolean }>(
        "SELECT is_excluded FROM transactions WHERE id=$1",
        [drop],
      ))!.is_excluded,
    ).toBe(false);
    await expect(r.undo(undoToken)).rejects.toThrow(mod.ReconcileError);
  });

  it("remembers a dismissed pair until undone", async () => {
    const r = mod.createReconcile(pg.owner, ws);
    const [a, b] = [await id("ארומה תל אביב"), await id("ארומה תל אביב", "pending")];
    const { undoToken } = await r.dismiss(a, b);
    expect(await r.pairs()).toHaveLength(0);
    await r.undo(undoToken);
    expect(await r.pairs()).toHaveLength(1);
  });

  it("lists pending rows older than N days and hides them with undo", async () => {
    const r = mod.createReconcile(pg.owner, ws);
    const today = day(0);
    const stale = await r.stale(14, today);
    expect(stale.map((s) => s.description)).toEqual(["סופר פארם"]);
    const { undoToken } = await r.remove(stale.map((s) => s.id));
    expect(await r.stale(14, today)).toEqual([]);
    await r.undo(undoToken);
    expect(await r.stale(14, today)).toHaveLength(1);
  });
});

describe("generic descriptions", () => {
  it("keeps generic rows out of auto-categorization", async () => {
    const g = await import("@/server/lib/generic-descriptions");
    const { getTransactionsForCategorization } = await import("@/server/db/queries/transactions");
    expect(g.isGeneric("העברה 1234", ["העברה"])).toBe(true);
    expect(g.isGeneric("שופרסל", ["העברה"])).toBe(false);
    process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-generic-"));
    const sqlite = (await import("@/server/db/index")).getDb();
    sqlite
      .prepare(
        "INSERT OR IGNORE INTO sync_runs (id, workspace_id, provider, started_at, status, scrape_from_date) VALUES (1, 1, 'max', datetime('now'), 'completed', '2026-01-01')",
      )
      .run();
    const coffee = await id("נטפליקס");
    sqlite
      .prepare(
        `INSERT INTO transactions (id, workspace_id, account_number, date, processed_date, original_amount,
           original_currency, charged_amount, charged_currency, description, type, status, provider,
           sync_run_id, dedup_hash, kind)
         VALUES (?, 1, 'C1', '2026-01-01', '2026-01-01', -50, 'ILS', -50, 'ILS', 'נטפליקס',
                 'normal', 'completed', 'max', 1, 'generic-1', 'expense')`,
      )
      .run(coffee);
    expect(getTransactionsForCategorization(ws, [coffee])).toHaveLength(1);
    expect(g.addGenericPattern(ws, "  נטפליקס ")).toBe("נטפליקס");
    expect(getTransactionsForCategorization(ws, [coffee])).toHaveLength(0);
    g.removeGenericPattern(ws, "נטפליקס");
    expect(getTransactionsForCategorization(ws, [coffee])).toHaveLength(1);
  });
});

describe("manual recurring", () => {
  it("builds a series from overrides or attached charges", async () => {
    const { buildManualSeries } = await import("@/server/insights/manual-recurring");
    const item = {
      id: 1,
      name: "ועד בית",
      account: "",
      currency: "ILS",
      cadence: "monthly" as const,
      amount: null,
      dayOfMonth: null,
      startDate: "2026-01-01",
    };
    const charges = [
      { id: 1, date: "2026-02-03", amount: -100, description: "x" },
      { id: 2, date: "2026-03-05", amount: -120, description: "x" },
    ];
    expect(buildManualSeries(item, charges)).toMatchObject({
      expectedAmount: 110,
      lastDate: "2026-03-05",
      status: "suggested",
    });
    expect(buildManualSeries({ ...item, amount: 90, dayOfMonth: 31 }, charges)).toMatchObject({
      expectedAmount: 90,
      lastDate: "2026-03-31",
    });
    expect(
      buildManualSeries({ ...item, dayOfMonth: 31 }, [{ ...charges[0], date: "2026-02-10" }])
        .lastDate,
    ).toBe("2026-02-28");
    expect(buildManualSeries({ ...item, amount: 50 }, []).lastDate).toBe("2026-01-01");
  });

  it("flows into insights, owns its attached charges, and soft-deletes", async () => {
    const { createManualRecurring } = await import("@/server/insights/manual-recurring");
    const { loadInsights } = await import("@/server/insights/data");
    const m = createManualRecurring(pg.owner, ws);
    const sid = await m.create({ name: "סטרימינג", cadence: "monthly", startDate: day(-3) });
    const netflix = await id("נטפליקס");
    await m.setAttached(sid, netflix, true);
    expect((await m.candidates(sid)).some((c) => c.id === netflix)).toBe(false);
    const found = (await loadInsights(ws, day(0))).series.find((s) => s.merchant === "סטרימינג");
    expect(found).toMatchObject({ expectedAmount: 50, cadence: "monthly" });
    await m.update(sid, { amount: 55 });
    expect(
      (await loadInsights(ws, day(0))).series.find((s) => s.merchant === "סטרימינג")
        ?.expectedAmount,
    ).toBe(55);
    await m.setDeleted(sid, true);
    expect(
      (await loadInsights(ws, day(0))).series.find((s) => s.merchant === "סטרימינג"),
    ).toBeUndefined();
    await m.setDeleted(sid, false);
    expect(await m.list()).toHaveLength(1);
    await expect(m.create({ name: "", cadence: "monthly", startDate: day(0) })).rejects.toThrow();
  });
});
