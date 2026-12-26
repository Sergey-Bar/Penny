import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-tax-rights-"));

import {
  createPgClient,
  createTaxDividend,
  createTaxLot,
  getBusinessProfile,
  getBusinessReport,
  isBusinessModeOn,
  listTaxDividends,
  listTaxLots,
  listTaxSales,
  runPostgresMigrations,
  sellTaxLots,
  setBusinessMode,
  setBusinessProfile,
  taxSummary,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let ws = 0;
let other = 0;
let legacyProfile: typeof import("@/server/db/queries/business-profile");
let legacyTax: typeof import("@/server/tax/center");
let legacyBusiness: typeof import("@/server/db/queries/business");
let legacyVat: typeof import("@/server/business/vat");
let v3Business: typeof import("@/server/v3/business");

function addTxn(
  workspaceId: number,
  runId: number,
  input: {
    date: string;
    description: string;
    amount: number;
    kind: "expense" | "income";
    categoryId?: number | null;
    share: number;
    hash: string;
  },
): void {
  sqlite
    .prepare(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, category_id, business_share_pct)
       VALUES (?, '1001', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'leumi', ?, ?, ?, ?, ?)`,
    )
    .run(
      workspaceId,
      input.date,
      input.date,
      input.amount,
      input.amount,
      input.description,
      runId,
      input.hash,
      input.kind,
      input.categoryId ?? null,
      input.share,
    );
}

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Tax rights v3").id;
  other = createWorkspace("Tax rights other").id;
  const categoryId = Number(
    sqlite
      .prepare(
        "INSERT INTO categories (workspace_id, name, color, kind, vat_deductible) VALUES (?, 'Deductible', '#123456', 'expense', 1)",
      )
      .run(ws).lastInsertRowid,
  );
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  addTxn(ws, runId, {
    date: "2026-01-10",
    description: "Office supplies",
    amount: -200,
    kind: "expense",
    categoryId,
    share: 50,
    hash: "tax-1",
  });
  addTxn(ws, runId, {
    date: "2026-01-11",
    description: "Personal shop",
    amount: -100,
    kind: "expense",
    categoryId,
    share: 0,
    hash: "tax-2",
  });
  addTxn(ws, runId, {
    date: "2026-02-01",
    description: "Client payment",
    amount: 1000,
    kind: "income",
    share: 100,
    hash: "tax-3",
  });
  sqlite
    .prepare(
      `INSERT INTO document_inbox
         (workspace_id, file_name, original_name, mime, size, sha256, kind, status, created_at)
       VALUES (?, 'f.csv', 'invoice.csv', 'text/csv', 10, 'tax-doc-1', 'statement', 'approved', '2026-02-05 09:00:00')`,
    )
    .run(ws);
  legacyProfile.setBusinessProfile(ws, {
    mode: "osek_murshe",
    vatRegistered: true,
    vatFrequency: "monthly",
    pricesIncludeVat: false,
    taxReservePct: 25,
    fiscalYear: 2026,
  });
  legacyProfile.setBusinessMode(ws, true);
  const insertLot = sqlite.prepare(
    `INSERT INTO tax_lots
       (workspace_id, asset_id, name, symbol, acquired_at, quantity, cost_ils, fees_ils, cpi_factor, notes)
     VALUES (?, NULL, 'Acme', 'ACME', ?, ?, ?, 0, 1, NULL)`,
  );
  const lot1 = Number(insertLot.run(ws, "2024-01-10", 10, 1000).lastInsertRowid);
  const lot2 = Number(insertLot.run(ws, "2024-06-10", 5, 750).lastInsertRowid);
  const insertSale = sqlite.prepare(
    `INSERT INTO tax_sales
       (workspace_id, lot_id, sold_at, quantity, proceeds_ils, fees_ils, cpi_factor, withholding_pct, notes)
     VALUES (?, ?, '2026-02-01', ?, ?, 0, 1.1, 25, NULL)`,
  );
  insertSale.run(ws, lot1, 10, 2000);
  insertSale.run(ws, lot2, 2, 400);
  sqlite
    .prepare(
      `INSERT INTO tax_dividends
         (workspace_id, name, paid_at, gross_ils, tax_withheld_ils, notes)
       VALUES (?, 'Acme', '2026-03-01', 400, 100, NULL)`,
    )
    .run(ws);
}

describe("v3 tax-rights parity and writes", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_tax_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    process.env.PENNY_DATABASE_URL = url;
    delete process.env.PENNY_DATABASE_APP_URL;
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    legacyProfile = await import("@/server/db/queries/business-profile");
    legacyTax = await import("@/server/tax/center");
    legacyBusiness = await import("@/server/db/queries/business");
    legacyVat = await import("@/server/business/vat");
    v3Business = await import("@/server/v3/business");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:tax-rights-fixture" });
  });

  afterAll(async () => {
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy business report, profile and VAT estimate", async () => {
    expect(await getBusinessReport(client, String(ws), "2026-01-01", "2026-12-31")).toEqual(
      legacyBusiness.getBusinessReport(ws, "2026-01-01", "2026-12-31"),
    );
    expect(await getBusinessProfile(client, String(ws))).toEqual(
      legacyProfile.getBusinessProfile(ws),
    );
    expect(await isBusinessModeOn(client, String(ws))).toBe(true);
    const today = "2026-03-01";
    expect(await v3Business.estimateVat(client, String(ws), { today })).toEqual(
      await legacyVat.estimateVat(ws, { today }),
    );
    expect(await v3Business.businessDeadlines(client, String(ws), today, 60)).toEqual(
      await legacyVat.businessDeadlines(ws, today, 60),
    );
    expect(await v3Business.businessTasks(client, String(ws), today)).toEqual(
      await legacyVat.businessTasks(ws, today),
    );
    const pkg = await v3Business.accountantPackage(client, String(ws), "2026-01-01", "2026-12-31");
    const legacyPkg = await legacyVat.accountantPackage(ws, "2026-01-01", "2026-12-31");
    const documents = pkg.documents.map(({ createdAt, ...doc }) => ({
      ...doc,
      date: createdAt.slice(0, 10),
    }));
    expect({ ...pkg, documents, generatedAt: legacyPkg.generatedAt }).toEqual({
      ...legacyPkg,
      documents: legacyPkg.documents.map(({ createdAt, ...doc }) => ({
        ...doc,
        date: createdAt.slice(0, 10),
      })),
    });
    expect(pkg.documents).toHaveLength(1);
  });

  it("matches the legacy tax center reads", async () => {
    expect(await listTaxLots(client, String(ws))).toEqual(await legacyTax.listTaxLots(ws));
    expect(await listTaxSales(client, String(ws))).toEqual(await legacyTax.listTaxSales(ws));
    expect(await listTaxDividends(client, String(ws))).toEqual(
      await legacyTax.listTaxDividends(ws),
    );
    expect(await taxSummary(client, String(ws))).toEqual(await legacyTax.taxSummary(ws));
    expect(await listTaxLots(client, String(other))).toEqual(await legacyTax.listTaxLots(other));
    expect(
      await getBusinessReport(client, String(other), "2026-01-01", "2026-12-31"),
    ).toMatchObject({
      expenses: 0,
      income: 0,
      rows: [],
    });
  });

  it("writes lots, FIFO sales, dividends and profile with audit and isolation", async () => {
    const lot = await createTaxLot(client, String(other), {
      name: "Beta",
      acquiredAt: "2025-01-01",
      quantity: 4,
      costIls: 400,
    });
    expect(lot).toMatchObject({ name: "Beta", quantity: 4, remainingQuantity: 4 });
    const sale = await sellTaxLots(client, String(other), {
      name: "Beta",
      soldAt: "2026-02-01",
      quantity: 5,
      proceedsIls: 500,
    });
    expect(sale?.unallocated).toBe(1);
    expect(sale?.sales).toHaveLength(1);
    const dividend = await createTaxDividend(client, String(other), {
      name: "Beta",
      paidAt: "2026-03-01",
      grossIls: 100,
      taxWithheldIls: 25,
    });
    expect(dividend).toMatchObject({ name: "Beta", grossIls: 100, taxWithheldIls: 25 });
    expect(await taxSummary(client, String(other))).toMatchObject({
      dividendsGross: 100,
      dividendsTax: 25,
      lots: 1,
    });

    expect(
      await createTaxLot(client, String(other), {
        name: "",
        acquiredAt: "2025-01-01",
        quantity: 1,
        costIls: 1,
      }),
    ).toBeNull();
    expect(
      await sellTaxLots(client, String(other), {
        name: "Beta",
        soldAt: "2026-02-01",
        quantity: -1,
        proceedsIls: 10,
      }),
    ).toBeNull();

    const profile = await setBusinessProfile(client, String(other), {
      mode: "osek_murshe",
      vatRegistered: true,
      vatFrequency: "bi_monthly",
      pricesIncludeVat: true,
      taxReservePct: 30,
      fiscalYear: 2026,
    });
    expect(profile).toMatchObject({ mode: "osek_murshe", vatRegistered: true, taxReservePct: 30 });
    await setBusinessMode(client, String(other), true);
    expect(await isBusinessModeOn(client, String(other))).toBe(true);
    const actions = (
      await client.all<{ action: string }>(
        "SELECT action FROM audit_log WHERE workspace_id = $1 ORDER BY id",
        [String(other)],
      )
    ).map((row) => row.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "tax.lot.create",
        "tax.sale.create",
        "tax.dividend.create",
        "business.profile.update",
        "business.mode.update",
      ]),
    );
    expect(await getBusinessProfile(client, String(ws))).toMatchObject({ vatFrequency: "monthly" });
  });
});
