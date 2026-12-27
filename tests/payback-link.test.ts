import { afterAll, beforeAll, describe, expect, it } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import {
  copyPgTransactionsToSqlite,
  copyPgTransactionLinksToSqlite,
  copySqliteTransactionsToPg,
  copySqliteTransactionLinksToPg,
} from "./helpers/pg-sqlite-mirror";

let pg: TestDatabase;
let db: ReturnType<typeof import("@/server/db/index").getDb>;
let paybacks: typeof import("@/server/db/queries/paybacks");
let txns: typeof import("@/server/db/queries/transactions");
let manual: typeof import("@/server/db/queries/manual-transactions");
let ws = 1;
let food = 0;

const range = (month: string) => [`${month}-01`, `${month}-31`] as const;

async function syncPgToSqlite() {
  db.prepare("DELETE FROM transaction_links WHERE workspace_id = ?").run(ws);
  await copyPgTransactionsToSqlite(pg.owner, db, ws);
  await copyPgTransactionLinksToSqlite(pg.owner, db, ws);
}

async function syncSqliteToPg() {
  await copySqliteTransactionsToPg(pg.owner, db, ws);
  await copySqliteTransactionLinksToPg(pg.owner, db, ws);
}

async function add(
  kind: "expense" | "income",
  amount: number,
  date: string,
  description: string,
  businessSharePct = 0,
) {
  const id = await manual.createManualTransaction(
    ws,
    {
      kind,
      amount,
      date,
      description,
      categoryId: kind === "expense" ? food : null,
      businessSharePct,
    },
    [],
    pg.owner,
  );
  await syncPgToSqlite();
  return id;
}

async function link(id: number, targetId: number) {
  const result = paybacks.linkPayback(ws, id, targetId);
  await syncSqliteToPg();
  return result;
}

async function unlink(creditId: number) {
  const result = paybacks.unlinkPayback(ws, creditId);
  await syncSqliteToPg();
  return result;
}

const shareOf = async (id: number) =>
  Number(
    (await pg.owner.get<{ share: number }>(
      "SELECT business_share_pct AS share FROM transactions WHERE workspace_id = $1 AND id = $2",
      [ws, id],
    ))!.share,
  );

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-payback-"));
  pg = await createTestDatabase("penny_payback_link");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  db = (await import("@/server/db/index")).getDb();
  paybacks = await import("@/server/db/queries/paybacks");
  txns = await import("@/server/db/queries/transactions");
  manual = await import("@/server/db/queries/manual-transactions");
  const { ensureCategory } = await import("@/server/db/queries/categories");
  ws = (db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number }).id;
  ensureCategory(ws, "אוכל", undefined, "expense");
  food = (
    db.prepare("SELECT id FROM categories WHERE workspace_id = ? AND name = 'אוכל'").get(ws) as {
      id: number;
    }
  ).id;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Payback', 'payback')",
    [ws],
  );
  await pg.owner.query(
    `INSERT INTO categories (id, workspace_id, name, kind, color)
     VALUES ($1, $2, 'אוכל', 'expense', '#000000')`,
    [food, ws],
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  db?.close();
  await pg?.close();
  await stopSharedPostgres();
});

describe("payback links", () => {
  it("turns a Bit credit into an offset for the expense it repays", async () => {
    const dinner = await add("expense", 300, "2026-11-10", "ארוחה");
    const bit = await add("income", 150, "2026-11-11", "ביט מדנה");
    const [from, to] = range("2026-11");

    expect(txns.getPeriodTotal(ws, from, to)).toBe(300);
    expect(txns.getTransactionsSummary(ws, from, to).income.total).toBe(150);

    expect(await link(bit, dinner)).toEqual({ ok: true });

    expect(txns.getPeriodTotal(ws, from, to)).toBe(150);
    const summary = txns.getTransactionsSummary(ws, from, to);
    expect(summary.income.total).toBe(0);
    expect(summary.expense.total).toBe(150);
    const breakdown = txns.getCategoryBreakdown(ws, from, to);
    expect(breakdown.find((b) => b.categoryId === food)?.amount).toBe(150);
  });

  it("lets two credits cover one expense but never more than it costs", async () => {
    const dinner = await add("expense", 600, "2026-12-05", "ארוחה גדולה");
    const first = await add("income", 200, "2026-12-06", "ביט דנה");
    const second = await add("income", 400, "2026-12-07", "ביט יוסי");
    const third = await add("income", 100, "2026-12-08", "ביט נוסף");
    const [from, to] = range("2026-12");

    expect(await link(first, dinner)).toEqual({ ok: true });
    expect(await link(second, dinner)).toEqual({ ok: true });
    expect(await link(third, dinner)).toEqual({ ok: false, code: "too-large" });
    expect(txns.getPeriodTotal(ws, from, to)).toBe(0);

    expect(paybacks.getPaybackState(ws, dinner)?.coveredAbs).toBe(600);
    expect(await unlink(second)).toBe(true);
    expect(txns.getPeriodTotal(ws, from, to)).toBe(400);
    // The refused third credit was never linked, so it still counts as income alongside the unlinked one.
    expect(txns.getTransactionsSummary(ws, from, to).income.total).toBe(500);
    expect(paybacks.getPaybackState(ws, dinner)?.links).toHaveLength(1);
  });

  it("carries the expense's business share onto the credit and gives its own back on unlink", async () => {
    const dinner = await add("expense", 400, "2026-10-06", "ארוחת עסקים", 50);
    const bit = await add("income", 200, "2026-10-07", "ביט", 100);
    const [from, to] = range("2026-10");

    // Half of the dinner is business, so the personal expense is 200 before the payback.
    expect(txns.getPeriodTotal(ws, from, to)).toBe(200);

    expect(await link(bit, dinner)).toEqual({ ok: true });
    expect(await shareOf(bit)).toBe(50);
    // The credit now nets 100 personal against the 200 personal expense it repays.
    expect(txns.getPeriodTotal(ws, from, to)).toBe(100);

    expect(await unlink(bit)).toBe(true);
    expect(await shareOf(bit)).toBe(100);
    expect(txns.getPeriodTotal(ws, from, to)).toBe(200);
  });

  it("moves linked credits when the expense's business share is edited", async () => {
    const dinner = await add("expense", 500, "2026-07-06", "ציוד משרדי");
    const bit = await add("income", 200, "2026-07-07", "ביט");
    const [from, to] = range("2026-07");

    expect(await link(bit, dinner)).toEqual({ ok: true });
    expect(txns.getPeriodTotal(ws, from, to)).toBe(300);

    // All of it becomes business, so the credit has to follow or 200 stays as personal spending.
    await manual.updateTransactionFields(ws, dinner, { businessSharePct: 100 }, [], pg.owner);
    await syncPgToSqlite();
    expect(await shareOf(bit)).toBe(100);
    expect(txns.getPeriodTotal(ws, from, to)).toBe(0);

    await manual.updateTransactionFields(ws, dinner, { businessSharePct: 40 }, [], pg.owner);
    await syncPgToSqlite();
    expect(await shareOf(bit)).toBe(40);
    // 300 personal left on the expense, 120 on the credit.
    expect(txns.getPeriodTotal(ws, from, to)).toBe(180);

    // Unlinking still gives the credit its own share back, not the expense's last one.
    expect(await unlink(bit)).toBe(true);
    expect(await shareOf(bit)).toBe(0);
    expect(txns.getPeriodTotal(ws, from, to)).toBe(300);
  });

  it("keeps a fully business expense and its payback out of the personal totals", async () => {
    const software = await add("expense", 300, "2026-09-02", "תוכנה", 100);
    const bit = await add("income", 300, "2026-09-03", "החזר חברה");
    const [from, to] = range("2026-09");

    expect(await link(bit, software)).toEqual({ ok: true });
    expect(await shareOf(bit)).toBe(100);
    expect(txns.getPeriodTotal(ws, from, to)).toBe(0);
    expect(txns.getTransactionsSummary(ws, from, to).income.total).toBe(0);

    // Deleting the expense gives the credit its own share back too, not just its kind.
    await manual.deleteManualTransaction(ws, software, pg.owner);
    await syncPgToSqlite();
    expect(await shareOf(bit)).toBe(0);
  });

  it("gives the credit its own kind and category back when the expense is deleted", async () => {
    const dinner = await add("expense", 900, "2027-01-09", "מסעדה");
    const bit = await add("income", 900, "2027-01-10", "ביט");

    expect(await link(dinner, bit)).toEqual({ ok: true });
    await manual.deleteManualTransaction(ws, dinner, pg.owner);
    await syncPgToSqlite();

    const row = db
      .prepare("SELECT kind, category_id AS categoryId FROM transactions WHERE id = ?")
      .get(bit) as {
      kind: string;
      categoryId: number | null;
    };
    expect(row).toEqual({ kind: "income", categoryId: null });
    expect(paybacks.getPaybackState(ws, bit)?.links).toEqual([]);
  });

  it("suggests nearby opposite rows and stops suggesting a credit once it is linked", async () => {
    const dinner = await add("expense", 220, "2027-02-03", "פיצה");
    const bit = await add("income", 200, "2027-02-04", "ביט");

    const suggested = paybacks.getPaybackState(ws, bit)?.candidates ?? [];
    expect(suggested.map((c) => c.id)).toContain(dinner);

    expect(await link(bit, dinner)).toEqual({ ok: true });
    const other = await add("expense", 220, "2027-02-05", "עוד פיצה");
    expect((paybacks.getPaybackState(ws, other)?.candidates ?? []).map((c) => c.id)).not.toContain(
      bit,
    );
  });
});
