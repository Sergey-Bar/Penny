import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
const ws = 1;
const other = 2;
let ids: number[];

const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

beforeAll(async () => {
  pg = await createTestDatabase("penny_reconcile_money");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    `INSERT INTO workspaces (id, name, slug)
     VALUES (1, 'Money', 'money'), (2, 'Other', 'other')`,
  );
  const cats = await pg.owner.all<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES (1, 'Food', '#fff', 'expense'), (1, 'Transport', '#fff', 'expense')
     RETURNING id::int AS id`,
  );
  void cats;
  const cred = (await pg.owner.get<{ id: number }>(
    `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES (1, 'max', 'max', '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea) RETURNING id::int AS id`,
  ))!.id;
  const run = async (date: string) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, status, scrape_from_date)
         VALUES (1, 'max', $1, $2::date, 'completed', $2::date) RETURNING id::int AS id`,
      [cred, date],
    ))!.id;
  let seq = 0;
  const insert = async (
    syncRunId: number,
    rows: { description: string; amount: number; date: string; status: string }[],
  ) => {
    for (const r of rows)
      await pg.owner.query(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            credential_id, dedup_hash, kind)
         VALUES (1, 'C9', $1::date, $1::date, $2, 'ILS', $2, 'ILS', $3, 'normal', $4, 'max', $5, $6, $7, 'expense')`,
        [r.date, r.amount, r.description, r.status, syncRunId, cred, `money-${++seq}`],
      );
  };
  await insert(await run(day(-6)), [
    { description: "רמי לוי", amount: -300, date: day(-6), status: "pending" },
    ...[-95, -65, -35, -5].map((d) => ({
      description: "ספוטיפיי",
      amount: -30,
      date: day(d),
      status: "completed",
    })),
  ]);
  await insert(await run(day(-1)), [
    { description: "רמי לוי", amount: -300, date: day(-5), status: "completed" },
  ]);
  ids = (
    await pg.owner.all<{ id: number }>(
      "SELECT id::int AS id FROM transactions WHERE workspace_id=$1 AND description='רמי לוי' ORDER BY id",
      [ws],
    )
  ).map((r) => r.id);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const state = async (id: number) => {
  const row = await pg.owner.get<{
    category_id: number | null;
    category_source: string | null;
    owner: string | null;
    is_excluded: boolean;
    needs_review: boolean;
  }>(
    `SELECT category_id::int AS category_id, category_source, owner, is_excluded, needs_review
       FROM transactions WHERE id=$1`,
    [id],
  );
  return {
    row: row
      ? {
          ...row,
          is_excluded: row.is_excluded ? 1 : 0,
          needs_review: row.needs_review ? 1 : 0,
        }
      : undefined,
    tags: await pg.owner.all(
      "SELECT tag FROM transaction_tags WHERE transaction_id=$1 ORDER BY tag",
      [id],
    ),
    parts: await pg.owner.all<{ position: number; category_id: number; amount_cents: number }>(
      `SELECT position, category_id::int AS category_id, amount_cents
         FROM transaction_allocations WHERE transaction_id=$1 ORDER BY position`,
      [id],
    ),
    links: await pg.owner.all<{ series_id: number }>(
      "SELECT series_id::int AS series_id FROM manual_recurring_txns WHERE transaction_id=$1",
      [id],
    ),
  };
};

describe("duplicate merge money correctness", () => {
  it("carries the split, owner and recurring link, and undo restores both rows exactly", async () => {
    const { createReconcile } = await import("@/server/finance/reconcile");
    const { createManualRecurring } = await import("@/server/insights/manual-recurring");
    const [pending, booked] = ids;
    const cats = (
      await pg.owner.all<{ id: number }>(
        "SELECT id::int AS id FROM categories WHERE workspace_id=$1 LIMIT 2",
        [ws],
      )
    ).map((c) => c.id);
    const series = await createManualRecurring(pg.owner, ws).create({
      name: "סופר",
      cadence: "monthly",
      startDate: day(-30),
    });
    await pg.owner.query(
      "UPDATE transactions SET owner='דנה', category_id=$1, category_source='user' WHERE id=$2",
      [cats[0], pending],
    );
    await pg.owner.query(
      "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES ($1, $2, 'בית')",
      [ws, pending],
    );
    await pg.owner.query(
      `INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents)
       VALUES ($1, 0, $2, 20000), ($1, 1, $3, 10000)`,
      [pending, cats[0], cats[1]],
    );
    await pg.owner.query(
      "INSERT INTO manual_recurring_txns (series_id, transaction_id) VALUES ($1, $2)",
      [series, pending],
    );
    const before = [await state(pending), await state(booked)];

    const r = createReconcile(pg.owner, ws);
    expect((await r.pairs()).map((p) => p.keepId)).toEqual([booked]);
    const { undoToken } = await r.merge(booked, pending);
    const merged = await state(booked);
    expect(merged.row).toMatchObject({ owner: "דנה", category_id: cats[0], is_excluded: 0 });
    expect(merged.tags).toEqual([{ tag: "בית" }]);
    expect(merged.parts.map((p) => p.amount_cents)).toEqual([20000, 10000]);
    expect(merged.links).toEqual([{ series_id: series }]);
    expect((await state(pending)).row).toMatchObject({ is_excluded: 1 });

    // Another workspace cannot use the token or touch these rows.
    await expect(createReconcile(pg.owner, other).undo(undoToken)).rejects.toThrow();
    await expect(createReconcile(pg.owner, other).merge(booked, pending)).rejects.toThrow();

    await r.undo(undoToken);
    expect([await state(pending), await state(booked)]).toEqual(before);
  });
});

describe("manual recurring vs auto-detection", () => {
  it("a series made by hand owns its charges, so they are not detected a second time", async () => {
    const { loadInsights } = await import("@/server/insights/data");
    const { createManualRecurring } = await import("@/server/insights/manual-recurring");
    const spotify = async () =>
      (await loadInsights(ws, day(0))).series.filter(
        (s) => s.merchant.includes("ספוטיפיי") || s.merchant === "מוזיקה",
      );
    expect(await spotify()).toHaveLength(1); // auto-detected on its own

    const m = createManualRecurring(pg.owner, ws);
    const sid = await m.create({ name: "מוזיקה", cadence: "monthly", startDate: day(-95) });
    for (const t of await pg.owner.all<{ id: number }>(
      "SELECT id::int AS id FROM transactions WHERE workspace_id=$1 AND description='ספוטיפיי'",
      [ws],
    ))
      await m.setAttached(sid, t.id, true);
    expect((await spotify()).map((s) => [s.merchant, s.expectedAmount])).toEqual([["מוזיקה", 30]]);
    // Attaching another workspace's row is refused.
    await expect(
      createManualRecurring(pg.owner, other).setAttached(sid, ids[0], true),
    ).rejects.toThrow();
  });
});
