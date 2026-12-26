import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setBusinessProfile } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let vat: typeof import("@/server/business/vat");
let bot: typeof import("@/server/bot/business");
let db: TestDatabase;
let israelToday: typeof import("@/server/lib/date-utils").israelToday;

beforeAll(async () => {
  db = await createTestDatabase("penny_business_vat_db");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  ({ israelToday } = await import("@/server/lib/date-utils"));
  vat = await import("@/server/business/vat");
  bot = await import("@/server/bot/business");
  await setBusinessProfile(db.owner, "1", {
    mode: "osek_murshe",
    vatRegistered: true,
    vatFrequency: "monthly",
    pricesIncludeVat: false,
    taxReservePct: 25,
    fiscalYear: 2026,
  });
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

describe("business VAT", () => {
  it("estimates the current period and lists deadlines", async () => {
    const estimate = await vat.estimateVat(1, { today: "2026-03-10" });
    expect(estimate.rate).toBe(0.18);
    expect(estimate.period.year).toBe(2026);
    expect(estimate.source).toMatchObject({ year: 2026 });
    expect(estimate.output.vat).toBe(0);
    expect(estimate.payable).toBe(0);

    const deadlines = await vat.businessDeadlines(1, "2026-03-01", 60);
    expect(deadlines.some((deadline) => deadline.kind === "vat")).toBe(true);
    expect(deadlines.every((deadline) => deadline.year === 2026)).toBe(true);
  });

  it("turns the profile into tasks and an accountant package", async () => {
    expect((await vat.businessTasks(1, "2026-03-01")).length).toBeGreaterThan(0);
    const pkg = await vat.accountantPackage(1, "2026-03-01", "2026-03-31");
    expect(pkg.from).toBe("2026-03-01");
    expect(pkg.profile.vatRegistered).toBe(true);
    expect(pkg.documents).toEqual([]);
    expect(pkg.note).toContain("Not a filing");
  });

  it("renders the business messages", async () => {
    expect(await bot.vatMessage(1, false)).toContain("מע״מ");
    expect(await bot.deadlinesMessage(1)).toContain("VAT report");
    expect(await bot.deadlinesMessage(3)).toContain("אין מועדי");
    expect(await bot.businessMonthMessage(1, false)).toContain("עסקי");
    expect((await bot.accountantFile(1)).buffer.length).toBeGreaterThan(0);
  });

  it("shows a carry-forward and exports business rows plus documents", async () => {
    const today = israelToday();
    const category = await db.owner.query<{ id: string }>(
      `INSERT INTO categories (workspace_id, name, color, kind, vat_deductible)
       VALUES (1, 'Deductible supplies', '#123456', 'expense', true) RETURNING id::text AS id`,
    );
    const run = await db.owner.query<{ id: string }>(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES (1, 'manual', now(), 'completed', $1::date) RETURNING id::text AS id`,
      [today],
    );
    await db.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, category_id, business_share_pct)
       VALUES (1, 'cash', $1::date, $1::date, -100, 'ILS', -100, 'ILS', 'Deductible supplies',
               'normal', 'completed', 'manual', $2, 'vat-doc-txn', 'expense', $3, 100)`,
      [today, run.rows[0].id, category.rows[0].id],
    );
    await db.owner.query(
      `INSERT INTO document_inbox
         (workspace_id, file_name, original_name, mime, size, sha256, kind, status, created_at)
       VALUES (1, 'f.csv', 'invoice.csv', 'text/csv', 10, 'vat-doc-1', 'statement', 'approved',
               $1::timestamp)`,
      [`${today} 10:00:00`],
    );

    const message = await bot.vatMessage(1, false);
    expect(message).toContain("לקיזוז");

    const file = await bot.accountantFile(1);
    expect(file.filename).toBe(`penny-accountant-${today.slice(0, 7)}-01-${today}.csv`);
    expect(file.buffer.toString("utf8")).toContain("Deductible supplies");
    expect(file.buffer.toString("utf8")).toContain("invoice.csv");
  });
});
