import { describe, it, expect, beforeAll, afterAll } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

// #406 / I23: the same month must produce the same totals on every surface. The fixture uses a
// household month that starts on the 10th, so a calendar request cannot silently become a budget one.
let db: ReturnType<typeof import("@/server/db/index").getDb>;
let ws: number;
let pg: TestDatabase;

const insert = (description: string, charged: number, date: string, processed: string) =>
  db
    .prepare(
      `INSERT INTO transactions (workspace_id, account_number, date, processed_date, original_amount,
         original_currency, charged_amount, charged_currency, description, type, status, provider,
         sync_run_id, dedup_hash, kind, is_excluded)
       VALUES (?, 'cash', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'cash', 1, ?, 'expense', 0)`,
    )
    .run(ws, date, processed, charged, charged, description, `${description}-${charged}-${date}`);

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-summary-period-"));
  pg = await createTestDatabase("penny_summary_period");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  db = (await import("@/server/db/index")).getDb();
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  db.prepare(
    "INSERT OR IGNORE INTO sync_runs (id, workspace_id, provider, started_at, completed_at, status, scrape_from_date) VALUES (1, ?, 'cash', '1970-01-01', '1970-01-01', 'completed', '1970-01-01')",
  ).run(ws);

  const { getPlan, savePlan } = await import("@/server/db/queries/plan");
  savePlan(ws, { ...getPlan(ws), monthStartDay: 10 });

  insert("Purchase charged after bill day", -100, "2026-12-03", "2026-12-10");
  insert("Purchase later in December", -200, "2026-12-12", "2026-12-15");
  insert("November budget row", -400, "2026-11-15", "2026-11-16");

  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Summary', 'summary')");
  await pg.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, started_at, completed_at, status, scrape_from_date)
     VALUES (1, 1, 'cash', '1970-01-01', '1970-01-01', 'completed', '1970-01-01')`,
  );
  const mirror = async (description: string, charged: number, date: string) =>
    pg.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, is_excluded)
       VALUES (1, 'cash', $1::date, $1::date, $2, 'ILS', $2, 'ILS', $3, 'normal', 'completed',
         'cash', 1, $4, 'expense', false)`,
      [date, charged, description, `${description}-${charged}-${date}`],
    );
  await mirror("Purchase charged after bill day", -100, "2026-12-03");
  await mirror("Purchase later in December", -200, "2026-12-12");
  await mirror("November budget row", -400, "2026-11-15");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("summary period contract", () => {
  it("uses the calendar month for explicit from/to, regardless of monthStartDay", async () => {
    const { GET } = await import("@/app/api/summary/route");
    const res = await GET(
      new Request("http://127.0.0.1/api/summary?from=2026-12-01&to=2026-12-31"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.range).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-31",
      basis: "calendar",
    });
    // The purchase charged on the 10th is still December's spend because its transaction date is the 3rd.
    expect(body.periodTotal).toBe(300);
    expect(body.transactionCount).toBe(2);
    expect(body.monthLabel).toBe("December");
    // Category budgets keep following the workspace period (10 Nov - 9 Dec), and the category
    // rows use that same period: an uncategorized Nov 15 row is included in the category data even
    // though the calendar top-line excludes it.
    expect(body.budgetRange).toMatchObject({ from: "2026-11-10", to: "2026-12-09" });
    expect(body.uncategorized.spent).toBe(500);
  });

  it("opts into the workspace budget period only when basis=budget is explicit", async () => {
    const { GET } = await import("@/app/api/summary/route");
    const res = await GET(
      new Request("http://127.0.0.1/api/summary?basis=budget&from=2026-12-01&to=2025-01-01"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.range).toMatchObject({
      from: "2026-11-10",
      to: "2026-12-09",
      basis: "budget",
      key: "2026-11",
    });
    expect(body.periodTotal).toBe(500);
  });

  it("matches the transactions surface for the same calendar range", async () => {
    const { GET } = await import("@/app/api/summary/route");
    const summary = await (
      await GET(new Request("http://127.0.0.1/api/summary?from=2026-12-01&to=2026-12-31"))
    ).json();
    const { queryTransactions } = await import("@/server/db/queries/transactions");
    const list = queryTransactions(ws, { from: "2026-12-01", to: "2026-12-31", limit: 100 });
    expect(list.total).toBe(summary.transactionCount);
    expect(list.transactions.reduce((sum, row) => sum - row.chargedAmount, 0)).toBe(
      summary.periodTotal,
    );
  });
});
