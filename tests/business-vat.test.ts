import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setBusinessProfile } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import {
  amountWithVat,
  businessDeadlines,
  estimateVat,
  type VatEstimate,
} from "@/server/business/vat";

let db: TestDatabase;
let officeId: number;
let arnonaId: number;
let runId: number;
let sequence = 0;

const businessProfile = {
  mode: "osek_murshe" as const,
  vatRegistered: true,
  vatFrequency: "monthly" as const,
  pricesIncludeVat: false,
  taxReservePct: 0,
  fiscalYear: 2026,
};

async function txn(input: {
  date: string;
  amount: number;
  categoryId: number | null;
  kind: "expense" | "income";
}) {
  sequence += 1;
  await db.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, category_id, business_share_pct)
     VALUES (1, 'A1', $1::date, $1::date, $2, 'ILS', $2, 'ILS', 'test', 'normal', 'completed',
             'manual', $3, $4, $5, $6, 100)`,
    [input.date, input.amount, runId, `vat-${sequence}`, input.kind, input.categoryId],
  );
}

beforeAll(async () => {
  db = await createTestDatabase("penny_business_vat");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  sequence = 0;
  await db.owner.query(
    `DELETE FROM transactions;
     DELETE FROM categories;
     DELETE FROM sync_runs;
     DELETE FROM workspace_settings;`,
  );
  const run = await db.owner.query<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 'manual', now(), 'completed', '2026-01-01') RETURNING id::text AS id`,
  );
  runId = Number(run.rows[0].id);
  await setBusinessProfile(db.owner, "1", businessProfile);
  const office = await db.owner.query<{ id: string }>(
    `INSERT INTO categories (workspace_id, name, color, icon, kind, vat_deductible)
     VALUES (1, 'VAT Test Office', '#000000', 'x', 'expense', true) RETURNING id::text AS id`,
  );
  officeId = Number(office.rows[0].id);
  const arnona = await db.owner.query<{ id: string }>(
    `INSERT INTO categories (workspace_id, name, color, icon, kind, vat_deductible)
     VALUES (1, 'Arnona', '#B8A98F', 'landmark', 'expense', false) RETURNING id::text AS id`,
  );
  arnonaId = Number(arnona.rows[0].id);
});

describe("amountWithVat", () => {
  it("adds VAT to an exclusive amount", () => {
    expect(amountWithVat(1000, 0.18, false)).toEqual({ net: 1000, vat: 180, gross: 1180 });
  });

  it("extracts VAT from an inclusive amount", () => {
    const line = amountWithVat(1180, 0.18, true);
    expect(line.gross).toBe(1180);
    expect(line.vat).toBe(180);
    expect(Math.round(line.net)).toBe(1000);
  });

  it("keeps cents at the boundary", () => {
    expect(amountWithVat(1, 0.18, false)).toEqual({ net: 1, vat: 0.18, gross: 1.18 });
  });

  it("preserves the sign of a credit note or refund", () => {
    expect(amountWithVat(-1000, 0.18, false)).toEqual({ net: -1000, vat: -180, gross: -1180 });
    expect(amountWithVat(-1180, 0.18, true)).toEqual({ net: -1000, vat: -180, gross: -1180 });
  });
});

describe("input VAT", () => {
  it("claims input VAT only from categories with the deductible flag", async () => {
    await txn({ date: "2026-03-05", amount: 50_000, categoryId: null, kind: "income" });
    await txn({ date: "2026-03-06", amount: -10_000, categoryId: officeId, kind: "expense" });
    await txn({ date: "2026-03-07", amount: -8_000, categoryId: arnonaId, kind: "expense" });

    const estimate = await estimateVat(1, { today: "2026-03-10" });
    expect(estimate.output.vat).toBe(9_000);
    expect(estimate.input.net).toBe(10_000);
    expect(estimate.input.vat).toBe(1_800);
    expect(estimate.payable).toBe(7_200);
  });

  it("lets a refund reduce input VAT instead of increasing it", async () => {
    await txn({ date: "2026-03-05", amount: 50_000, categoryId: null, kind: "income" });
    await txn({ date: "2026-03-06", amount: -10_000, categoryId: officeId, kind: "expense" });
    await txn({ date: "2026-03-20", amount: 2_000, categoryId: officeId, kind: "expense" });

    const estimate = await estimateVat(1, { today: "2026-03-25" });
    expect(estimate.input.net).toBe(8_000);
    expect(estimate.input.vat).toBe(1_440);
    expect(estimate.payable).toBe(7_560);
  });

  it("carries a negative input VAT when refunds exceed expenses", async () => {
    await txn({ date: "2026-03-05", amount: 50_000, categoryId: null, kind: "income" });
    await txn({ date: "2026-03-06", amount: -10_000, categoryId: officeId, kind: "expense" });
    await txn({ date: "2026-03-20", amount: 12_000, categoryId: officeId, kind: "expense" });

    const estimate = await estimateVat(1, { today: "2026-03-25" });
    expect(estimate.input.net).toBe(-2_000);
    expect(estimate.input.vat).toBe(-360);
    expect(estimate.payable).toBe(9_360);
  });

  it("carries a negative output VAT when income refunds exceed sales", async () => {
    await txn({ date: "2026-03-05", amount: 10_000, categoryId: null, kind: "income" });
    await txn({ date: "2026-03-06", amount: -12_000, categoryId: null, kind: "income" });
    await txn({ date: "2026-03-07", amount: -5_000, categoryId: officeId, kind: "expense" });

    const estimate = await estimateVat(1, { today: "2026-03-25" });
    expect(estimate.output.net).toBe(-2_000);
    expect(estimate.output.vat).toBe(-360);
    expect(estimate.input.vat).toBe(900);
    expect(estimate.payable).toBe(0);
    expect(estimate.carryForward).toBe(1_260);
  });
});

describe("osek patur", () => {
  it("returns no VAT at all for a business that is not VAT registered", async () => {
    await setBusinessProfile(db.owner, "1", {
      mode: "osek_patur",
      vatRegistered: false,
    });
    await txn({ date: "2026-03-05", amount: 50_000, categoryId: null, kind: "income" });
    await txn({ date: "2026-03-06", amount: -10_000, categoryId: officeId, kind: "expense" });

    const estimate = await estimateVat(1, { today: "2026-03-10" });
    expect(estimate.output).toEqual({ net: 0, vat: 0, gross: 0 });
    expect(estimate.input).toEqual({ net: 0, vat: 0, gross: 0 });
    expect(estimate.payable).toBe(0);
    expect(estimate.carryForward).toBe(0);
  });

  it("compares the year-to-date turnover with the official 2026 ceiling", async () => {
    await setBusinessProfile(db.owner, "1", {
      mode: "osek_patur",
      vatRegistered: false,
    });
    await txn({ date: "2026-02-05", amount: 130_000, categoryId: null, kind: "income" });
    const estimate = await estimateVat(1, { today: "2026-03-10" });
    expect(estimate.patur).toMatchObject({
      year: 2026,
      ceiling: 122_833,
      turnover: 130_000,
      overCeiling: true,
    });
    expect(estimate.patur?.source.url).toMatch(/gov\.il/);
    expect(estimate.note).toMatch(/above the official 2026 ceiling/);
  });
});

describe("2027 tax pack fallback", () => {
  it("estimates VAT with the latest pack and still lists the January deadline", async () => {
    const estimate: VatEstimate = await estimateVat(1, { today: "2027-01-05" });
    expect(estimate.source).toMatchObject({ year: 2027, status: "stale" });
    expect(estimate.rate).toBe(0.18);

    const deadlines = await businessDeadlines(1, "2027-01-05", 60);
    expect(deadlines).toContainEqual(
      expect.objectContaining({ kind: "vat", date: "2027-01-15", status: "stale" }),
    );
  });
});
