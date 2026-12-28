import { afterAll, beforeAll, describe, it, expect } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { copyPgTransactionToSqlite } from "./helpers/pg-sqlite-mirror";

let pg: TestDatabase;
let getDb: typeof import("@/server/db/index").getDb;
let createManualTransaction: typeof import("@/server/db/queries/manual-transactions").createManualTransaction;
let getBusinessReport: typeof import("@/server/db/queries/business").getBusinessReport;
let getPeriodTotal: typeof import("@/server/db/queries/transactions").getPeriodTotal;
let ensureCategory: typeof import("@/server/db/queries/categories").ensureCategory;
let ws = 1;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-business-"));
  pg = await createTestDatabase("penny_business");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  getDb = (await import("@/server/db/index")).getDb;
  ({ createManualTransaction } = await import("@/server/db/queries/manual-transactions"));
  ({ getBusinessReport } = await import("@/server/db/queries/business"));
  ({ getPeriodTotal } = await import("@/server/db/queries/transactions"));
  ({ ensureCategory } = await import("@/server/db/queries/categories"));
  ws = (getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number })
    .id;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Business', 'business')",
    [ws],
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("business report", () => {
  it("reports only the business share and leaves the rest to the household", async () => {
    const category = ensureCategory(ws, "ציוד משרדי", undefined, "expense");
    await pg.owner.query(
      `INSERT INTO categories (id, workspace_id, name, kind, color)
       VALUES ($1, $2, $3, 'expense', '#000000')`,
      [category.id, ws, category.name],
    );
    const first = await createManualTransaction(
      ws,
      {
        kind: "expense",
        amount: 200,
        date: "2026-01-10",
        description: "Adobe",
        categoryId: category.id,
        account: "cash",
        businessSharePct: 50,
      },
      [],
      pg.owner,
    );
    await copyPgTransactionToSqlite(pg.owner, getDb(), ws, first);
    const second = await createManualTransaction(
      ws,
      {
        kind: "expense",
        amount: 100,
        date: "2026-01-11",
        description: "סופר",
        categoryId: category.id,
        account: "cash",
      },
      [],
      pg.owner,
    );
    await copyPgTransactionToSqlite(pg.owner, getDb(), ws, second);

    const report = getBusinessReport(ws, "2026-01-01", "2026-12-31");
    expect(report.expenses).toBe(100);
    expect(report.businessTransactions).toBe(1);
    expect(report.months).toEqual([{ month: "2026-01", expenses: 100, income: 0, net: -100 }]);
    expect(report.categories[0]).toMatchObject({ name: "ציוד משרדי", expenses: 100, count: 1 });
    expect(report.rows[0]).toMatchObject({
      description: "Adobe",
      charged: -200,
      business: -100,
      pct: 50,
    });

    // The household total keeps both rows at their personal amount: 100 + 100.
    expect(getPeriodTotal(ws, "2026-01-01", "2026-12-31")).toBe(200);
  });

  it("counts a business income row as income, not as a negative expense", async () => {
    const id = await createManualTransaction(
      ws,
      {
        kind: "income",
        amount: 1000,
        date: "2026-02-01",
        description: "לקוח",
        account: "cash",
        businessSharePct: 100,
      },
      [],
      pg.owner,
    );
    await copyPgTransactionToSqlite(pg.owner, getDb(), ws, id);
    const report = getBusinessReport(ws, "2026-02-01", "2026-02-28");
    expect(report.income).toBe(1000);
    expect(report.expenses).toBe(0);
    expect(report.months[0]).toEqual({ month: "2026-02", expenses: 0, income: 1000, net: 1000 });
  });

  it("is empty when nothing carries a business share", async () => {
    const report = getBusinessReport(ws, "2025-01-01", "2025-01-31");
    expect(report).toMatchObject({
      expenses: 0,
      income: 0,
      businessTransactions: 0,
      months: [],
      categories: [],
      merchants: [],
    });
  });
});
