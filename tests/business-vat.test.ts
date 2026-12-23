import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { setBusinessProfile } from "@/server/db/queries/business-profile";
import {
  amountWithVat,
  businessDeadlines,
  estimateVat,
  type VatEstimate,
} from "@/server/business/vat";

let officeId: number;
let arnonaId: number;
let sequence = 0;

function txn(input: {
  date: string;
  amount: number;
  categoryId: number | null;
  kind: "expense" | "income";
}) {
  sequence += 1;
  holder.db
    .prepare(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, category_id, business_share_pct)
       VALUES (1, 'A1', ?, ?, ?, 'ILS', ?, 'ILS', 'test', 'normal', 'completed', 'manual', 1, ?, ?, ?, 100)`,
    )
    .run(
      input.date,
      input.date,
      input.amount,
      input.amount,
      `vat-${sequence}`,
      input.kind,
      input.categoryId,
    );
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys=ON");
  holder.db
    .prepare(
      "INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date) VALUES (1, 'manual', datetime('now'), 'completed', '2026-01-01')",
    )
    .run();
  setBusinessProfile(1, {
    mode: "osek_murshe",
    vatRegistered: true,
    vatFrequency: "monthly",
    pricesIncludeVat: false,
    taxReservePct: 0,
    fiscalYear: 2026,
  });
  officeId = Number(
    holder.db
      .prepare(
        "INSERT INTO categories (workspace_id, name, color, icon, kind) VALUES (1, 'VAT Test Office', '#000000', 'x', 'expense')",
      )
      .run().lastInsertRowid,
  );
  arnonaId = (
    holder.db
      .prepare("SELECT id FROM categories WHERE workspace_id = 1 AND name = 'Arnona'")
      .get() as { id: number }
  ).id;
});

afterEach(() => holder.db.close());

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
  it("claims input VAT only from categories with the deductible flag", () => {
    txn({ date: "2026-03-05", amount: 50_000, categoryId: null, kind: "income" });
    txn({ date: "2026-03-06", amount: -10_000, categoryId: officeId, kind: "expense" });
    txn({ date: "2026-03-07", amount: -8_000, categoryId: arnonaId, kind: "expense" });

    const estimate = estimateVat(1, { today: "2026-03-10" });
    expect(estimate.output.vat).toBe(9_000);
    expect(estimate.input.net).toBe(10_000);
    expect(estimate.input.vat).toBe(1_800);
    expect(estimate.payable).toBe(7_200);
  });

  it("lets a refund reduce input VAT instead of increasing it", () => {
    txn({ date: "2026-03-05", amount: 50_000, categoryId: null, kind: "income" });
    txn({ date: "2026-03-06", amount: -10_000, categoryId: officeId, kind: "expense" });
    txn({ date: "2026-03-20", amount: 2_000, categoryId: officeId, kind: "expense" });

    const estimate = estimateVat(1, { today: "2026-03-25" });
    expect(estimate.input.net).toBe(8_000);
    expect(estimate.input.vat).toBe(1_440);
    expect(estimate.payable).toBe(7_560);
  });

  it("carries a negative input VAT when refunds exceed expenses", () => {
    txn({ date: "2026-03-05", amount: 50_000, categoryId: null, kind: "income" });
    txn({ date: "2026-03-06", amount: -10_000, categoryId: officeId, kind: "expense" });
    txn({ date: "2026-03-20", amount: 12_000, categoryId: officeId, kind: "expense" });

    const estimate = estimateVat(1, { today: "2026-03-25" });
    expect(estimate.input.net).toBe(-2_000);
    expect(estimate.input.vat).toBe(-360);
    expect(estimate.payable).toBe(9_360);
  });

  it("carries a negative output VAT when income refunds exceed sales", () => {
    txn({ date: "2026-03-05", amount: 10_000, categoryId: null, kind: "income" });
    txn({ date: "2026-03-06", amount: -12_000, categoryId: null, kind: "income" });
    txn({ date: "2026-03-07", amount: -5_000, categoryId: officeId, kind: "expense" });

    const estimate = estimateVat(1, { today: "2026-03-25" });
    expect(estimate.output.net).toBe(-2_000);
    expect(estimate.output.vat).toBe(-360);
    expect(estimate.input.vat).toBe(900);
    expect(estimate.payable).toBe(0);
    expect(estimate.carryForward).toBe(1_260);
  });
});

describe("osek patur", () => {
  it("returns no VAT at all for a business that is not VAT registered", () => {
    setBusinessProfile(1, { mode: "osek_patur", vatRegistered: false });
    txn({ date: "2026-03-05", amount: 50_000, categoryId: null, kind: "income" });
    txn({ date: "2026-03-06", amount: -10_000, categoryId: officeId, kind: "expense" });

    const estimate = estimateVat(1, { today: "2026-03-10" });
    expect(estimate.output).toEqual({ net: 0, vat: 0, gross: 0 });
    expect(estimate.input).toEqual({ net: 0, vat: 0, gross: 0 });
    expect(estimate.payable).toBe(0);
    expect(estimate.carryForward).toBe(0);
  });

  it("compares the year-to-date turnover with the official 2026 ceiling", () => {
    setBusinessProfile(1, { mode: "osek_patur", vatRegistered: false });
    txn({ date: "2026-02-05", amount: 130_000, categoryId: null, kind: "income" });
    const estimate = estimateVat(1, { today: "2026-03-10" });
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
  it("estimates VAT with the latest pack and still lists the January deadline", () => {
    const estimate: VatEstimate = estimateVat(1, { today: "2027-01-05" });
    expect(estimate.source).toMatchObject({ year: 2027, status: "stale" });
    expect(estimate.rate).toBe(0.18);

    const deadlines = businessDeadlines(1, "2027-01-05", 60);
    expect(deadlines).toContainEqual(
      expect.objectContaining({ kind: "vat", date: "2027-01-15", status: "stale" }),
    );
  });
});
