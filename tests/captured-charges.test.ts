import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { closeV3Databases } from "@/server/v3/db";
import { runMigrations } from "@/server/db/migrate";
import { createCapturedCharge } from "@/server/db/queries/manual-transactions";
import { matchCapturedCharges } from "@/server/db/queries/captured-charges";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { copyPgTransactionToSqlite } from "./helpers/pg-sqlite-mirror";

let pg: TestDatabase;
const connections: Database.Database[] = [];

beforeAll(async () => {
  pg = await createTestDatabase("penny_captured_charges");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Captured', 'captured')",
  );
});

afterEach(() => {
  connections.splice(0).forEach((db) => db.close());
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

async function fixture() {
  const db = new Database(":memory:");
  connections.push(db);
  runMigrations(db);
  const ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  await pg.owner.query(
    `DELETE FROM transaction_tags WHERE transaction_id IN
       (SELECT id FROM transactions WHERE workspace_id = $1)`,
    [ws],
  );
  await pg.owner.query(
    `DELETE FROM transaction_allocations WHERE transaction_id IN
       (SELECT id FROM transactions WHERE workspace_id = $1)`,
    [ws],
  );
  await pg.owner.query("DELETE FROM transactions WHERE workspace_id = $1", [ws]);
  await pg.owner.query("DELETE FROM sync_runs WHERE workspace_id = $1", [ws]);
  const pgRunRow = await pg.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES ($1, 'max', 'completed', '2026-01-01', '2026-11-01') RETURNING id::text AS id`,
    [ws],
  );
  const pgRun = Number(pgRunRow!.id);
  const newRun = () =>
    Number(
      db
        .prepare(
          "INSERT INTO sync_runs (workspace_id,provider,status,scrape_from_date,started_at) VALUES (?,'max','completed','2026-01-01','2026-11-01')",
        )
        .run(ws).lastInsertRowid,
    );
  let run = newRun();
  const nextSync = () => (run = newRun());
  let n = 0;
  const bank = async (account: string, date: string, amount: number) => {
    n += 1;
    const id = 100_000 + n;
    db.prepare(
      `INSERT INTO transactions
         (id, workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, description, type, status, provider, sync_run_id, dedup_hash, kind)
       VALUES (?, ?, ?, ?, ?, ?, 'ILS', ?, 'SHUFERSAL', 'normal', 'completed', 'max', ?, ?, 'expense')`,
    ).run(id, ws, account, date, date, -amount, -amount, run, `b${n}`);
    await pg.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind)
       VALUES ($1, $2, $3, $3, $4, 'ILS', $4, 'ILS', 'SHUFERSAL', 'normal', 'completed', 'max',
               $5, $6, 'expense')`,
      [ws, account, date, -amount, pgRun, `pg-b${n}`],
    );
    return id;
  };
  const capture = async (input: {
    amount: number;
    description: string;
    date: string;
    last4?: string;
  }) => {
    const id = await createCapturedCharge(ws, input, pg.owner);
    await copyPgTransactionToSqlite(pg.owner, db, ws, id);
    return id;
  };
  const row = (id: number) =>
    db.prepare("SELECT * FROM transactions WHERE id=?").get(id) as
      Record<string, unknown> | undefined;
  return { db, ws, bank, capture, row, run: () => run, nextSync };
}

describe("captured charges", () => {
  it("lands on the named card as a pending manual expense", async () => {
    const { bank, capture, row } = await fixture();
    await bank("1234", "2026-10-01", 10);
    const id = await capture({
      amount: 123.45,
      description: "שופרסל",
      date: "2026-11-20",
      last4: "1234",
    });
    expect(row(id)).toMatchObject({
      account_number: "1234",
      provider: "manual",
      status: "pending",
      charged_amount: -123.45,
    });
    expect(String(row(id)?.dedup_hash)).toMatch(/^sms:/);
  });

  it("folds into its bank twin once, keeping the captured category", async () => {
    const { db, ws, bank, capture, row, run } = await fixture();
    await bank("1234", "2026-10-01", 10);
    const cat = (
      db
        .prepare("SELECT id FROM categories WHERE workspace_id=? AND kind='expense' LIMIT 1")
        .get(ws) as { id: number }
    ).id;
    const a = await capture({
      amount: 50,
      description: "x",
      date: "2026-11-20",
      last4: "1234",
    });
    const b = await capture({
      amount: 50,
      description: "y",
      date: "2026-11-20",
      last4: "1234",
    });
    db.prepare("UPDATE transactions SET category_id=?, category_source='user' WHERE id=?").run(
      cat,
      a,
    );
    expect(matchCapturedCharges(db, ws, run())).toBe(0); // no bank row yet
    const other = await bank("9999", "2026-11-21", 50); // other card: not a twin
    const twin = await bank("1234", "2026-11-22", 50);
    expect(matchCapturedCharges(db, ws, run())).toBe(1);
    expect(row(a)).toBeUndefined();
    expect(row(b)).toBeDefined(); // a second identical charge waits for its own bank row
    expect(row(twin)?.category_id).toBe(cat);
    expect(row(other)?.category_id).toBeNull();
  });

  it("ignores bank rows outside the date window or with another amount", async () => {
    const { db, ws, bank, capture, run } = await fixture();
    await capture({ amount: 20, description: "x", date: "2026-11-01" });
    await bank("5555", "2026-11-15", 20);
    await bank("5555", "2026-11-02", 21);
    expect(matchCapturedCharges(db, ws, run())).toBe(0);
    await bank("5555", "2026-11-03", 20); // card unknown: any account matches
    expect(matchCapturedCharges(db, ws, run())).toBe(1);
  });

  it("never folds a charge into a bank row an earlier sync already brought (counted once, never zero times)", async () => {
    const { db, ws, bank, capture, row, run, nextSync } = await fixture();
    const opts = { amount: 50, description: "x", date: "2026-11-20", last4: "1234" };
    await bank("1234", "2026-11-19", 50); // yesterday's genuine 50, synced before the text arrived
    const a = await capture(opts);
    const b = await capture(opts);
    nextSync();
    expect(matchCapturedCharges(db, ws, run())).toBe(0); // nothing new: both texts still count
    const twin = await bank("1234", "2026-11-21", 50);
    expect(matchCapturedCharges(db, ws, run())).toBe(1);
    expect(row(a)).toBeUndefined();
    nextSync(); // the next sync re-sends the same rows (no new ones): b must wait for its own twin
    expect(matchCapturedCharges(db, ws, run())).toBe(0);
    expect(row(b)).toBeDefined();
    expect(row(twin)).toBeDefined();
  });

  it("carries tags, owner, split and shares from the texted charge to the bank row", async () => {
    const { db, ws, bank, capture, row, run } = await fixture();
    const cats = (
      db
        .prepare("SELECT id FROM categories WHERE workspace_id=? AND kind='expense' LIMIT 2")
        .all(ws) as {
        id: number;
      }[]
    ).map((c) => c.id);
    const t = await capture({
      amount: 100,
      description: "x",
      date: "2026-11-20",
      last4: "1234",
    });
    db.prepare("UPDATE transactions SET owner='dana' WHERE id=?").run(t);
    db.prepare(
      "INSERT INTO transaction_tags (workspace_id,transaction_id,tag) VALUES (?,?,'trip')",
    ).run(ws, t);
    db.prepare("INSERT INTO transaction_allocations VALUES (?,0,?,6000),(?,1,?,4000)").run(
      t,
      cats[0],
      t,
      cats[1],
    );
    const twin = await bank("1234", "2026-11-21", 100);
    expect(matchCapturedCharges(db, ws, run())).toBe(1);
    expect(row(t)).toBeUndefined();
    expect(row(twin)?.owner).toBe("dana");
    expect(db.prepare("SELECT tag FROM transaction_tags WHERE transaction_id=?").all(twin)).toEqual(
      [{ tag: "trip" }],
    );
    expect(
      db
        .prepare(
          "SELECT amount_cents AS c FROM transaction_allocations WHERE transaction_id=? ORDER BY position",
        )
        .all(twin),
    ).toEqual([{ c: 6000 }, { c: 4000 }]);
  });
});

it("quick-add allows 20 adds a minute per device, then refuses until the window passes", async () => {
  const { underRateLimit } = await import("@/lib/quick-add");
  const hits = new Map<number, number[]>();
  for (let i = 0; i < 20; i++) expect(underRateLimit(hits, 1, 1000 + i)).toBe(true);
  expect(underRateLimit(hits, 1, 1500)).toBe(false);
  expect(underRateLimit(hits, 2, 1500)).toBe(true); // other devices are not affected
  expect(underRateLimit(hits, 1, 61_100)).toBe(true);
});
