import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NormalizedRow } from "@/lib/import/types";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let previewImport: typeof import("@/server/lib/import/preview").previewImport;

beforeAll(async () => {
  pg = await createTestDatabase("penny_preview_br");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Preview', 'preview') ON CONFLICT DO NOTHING",
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, 'Groceries', '#000000', 'expense'), (1, 'Salary', '#000000', 'income')
     ON CONFLICT DO NOTHING`,
  );
  ({ previewImport } = await import("@/server/lib/import/preview"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const row = (overrides: Record<string, unknown> = {} as Record<string, unknown>) => ({
  rowIndex: 1,
  date: "2024-05-05",
  processedDate: "2024-05-05",
  description: "Branch row",
  amount: 100,
  kind: "expense" as const,
  signedAmount: -100,
  refund: false,
  accountId: 1,
  categoryId: null,
  categorySource: "none" as const,
  tags: [] as string[],
  owner: null,
  businessSharePct: 0,
  memo: null,
  originalAmount: 100,
  originalCurrency: "ILS",
  installmentNumber: null,
  installmentTotal: null,
  identifier: null,
  balance: null,
  kindSource: "sign" as const,
  confidence: 0.9,
  reasons: [] as NormalizedRow["reasons"],
  ...overrides,
});

async function account(provider: string, number: string) {
  const result = await pg.owner.query(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES (1, $1, 'bank', $2, $3, 'ILS') RETURNING id::text AS id, number`,
    [provider, number, `Preview ${number}`],
  );
  return { id: Number(result.rows[0].id), number: result.rows[0].number as string };
}

async function insertStored(input: {
  accountId: number;
  accountNumber: string;
  date: string;
  description: string;
  amount: number;
  kind?: "expense" | "income" | "transfer";
}) {
  const run = await pg.owner.query(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, 'leumi', 'completed', '1970-01-01', '2026-01-01') RETURNING id::text AS id`,
  );
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, account_id, date, processed_date, original_amount,
        original_currency, charged_amount, description, type, status, provider, sync_run_id,
        dedup_hash, dedup_sequence, kind)
     VALUES (1, $1, $2, $3, $3, $4, 'ILS', $4, $5, 'normal', 'completed', 'leumi', $6, $7, 0, $8)`,
    [
      input.accountNumber,
      input.accountId,
      input.date,
      input.amount,
      input.description,
      Number(run.rows[0].id),
      `stored-${input.accountId}-${input.date}-${input.description}`,
      input.kind ?? "expense",
    ],
  );
}

async function insertRule(value: string, kind: string | null, categoryId: number | null) {
  const result = await pg.owner.query(
    `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
     VALUES (1, 'merchant', 'contains', $1, $2, $3) RETURNING id::text AS id`,
    [value, categoryId, kind],
  );
  return Number(result.rows[0].id);
}

async function expenseCategoryId(): Promise<number> {
  const result = await pg.owner.query(
    "SELECT id::text AS id FROM categories WHERE workspace_id = 1 AND kind = 'expense' LIMIT 1",
  );
  return Number(result.rows[0].id);
}

describe("preview account handling", () => {
  it("reports every row as an error when there is no destination account", async () => {
    const rows = [row({ rowIndex: 1, accountId: 1 }), row({ rowIndex: 2, accountId: 1 })];
    for (const accountId of [null, 999_999]) {
      const result = await previewImport(1, accountId, rows);
      expect(result.summary.errors).toBe(2);
      expect(result.summary.ready).toBe(0);
      expect(result.rows.every((r) => r.status === "error" && r.code === "accountMissing")).toBe(
        true,
      );
    }
  });

  it("returns an empty summary for no rows", async () => {
    const acc = await account("leumi", "preview-empty");
    const result = await previewImport(1, acc.id, []);
    expect(result.rows).toEqual([]);
    expect(result.summary).toMatchObject({ ready: 0, errors: 0, byAccount: [] });
  });
});

describe("preview statuses and summary", () => {
  it("mixes transfer, refund, income, repeated, fatal and possible-duplicate rows", async () => {
    const acc = await account("leumi", "preview-mixed");
    await insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-04",
      description: "Coffee Shop TLV",
      amount: -100,
    });

    const result = await previewImport(1, acc.id, [
      row({
        rowIndex: 1,
        accountId: acc.id,
        description: "Transfer Out",
        amount: 30,
        kind: "transfer",
        signedAmount: -30,
      }),
      row({
        rowIndex: 2,
        accountId: acc.id,
        description: "Refund Shop",
        amount: 50,
        refund: true,
        signedAmount: 50,
      }),
      row({
        rowIndex: 3,
        accountId: acc.id,
        description: "Salary",
        amount: 500,
        kind: "income",
        signedAmount: 500,
      }),
      row({
        rowIndex: 4,
        accountId: acc.id,
        description: "",
        amount: 10,
        signedAmount: -10,
      }),
      row({
        rowIndex: 5,
        accountId: acc.id,
        description: "Coffee Shop TLV Center",
        date: "2024-05-05",
        amount: 100,
        signedAmount: -100,
      }),
      row({
        rowIndex: 6,
        accountId: acc.id,
        description: "Refund Shop",
        amount: 50,
        refund: true,
        signedAmount: 50,
      }),
    ]);

    expect(result.rows.map((r) => r.status)).toEqual([
      "valid",
      "valid",
      "valid",
      "error",
      "possibleDuplicate",
      "valid",
    ]);
    expect(result.rows[3]).toMatchObject({ status: "error", code: "descriptionMissing" });
    expect(result.rows[4].reasons.map((r) => r.code)).toContain("possibleDuplicate");
    expect(result.rows[5].reasons.map((r) => r.code)).toContain("repeated");
    expect(result.summary).toMatchObject({
      ready: 4,
      duplicates: 0,
      possibleDuplicates: 1,
      errors: 1,
      transfers: 30,
      income: 500,
      expenses: -100,
      net: 600,
    });
    expect(result.summary.needsReview).toBeGreaterThan(0);
    expect(result.summary.autoCategorized).toBeGreaterThan(0);
    expect(result.summary.byAccount).toEqual([{ accountId: acc.id, count: 4, net: 570 }]);
  });

  it("flags a valid row whose reasons ask for review", async () => {
    const acc = await account("leumi", "preview-review");
    const result = await previewImport(1, acc.id, [
      row({
        rowIndex: 1,
        accountId: acc.id,
        description: "Sign ambiguous shop",
        reasons: [{ code: "signAmbiguous" }],
      }),
    ]);
    expect(result.summary.needsReview).toBe(1);
  });

  it("marks a stored identical row as a duplicate", async () => {
    const acc = await account("leumi", "preview-duplicate");
    await insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-06-01",
      description: "Same Shop",
      amount: -100,
    });
    const result = await previewImport(1, acc.id, [
      row({
        rowIndex: 1,
        accountId: acc.id,
        date: "2024-06-01",
        description: "Same Shop",
      }),
    ]);
    expect(result.summary.duplicates).toBe(1);
    expect(result.rows[0]).toMatchObject({ status: "duplicate", code: "duplicate" });
    expect(result.rows[0].reasons.map((r) => r.code)).toContain("duplicate");
  });

  it("applies a rule kind unless the user chose the kind", async () => {
    const acc = await account("leumi", "preview-rules");
    const kindRule = await insertRule("Rule kind merchant", "income", null);
    const categoryRule = await insertRule(
      "Rule category merchant",
      null,
      await expenseCategoryId(),
    );
    try {
      const result = await previewImport(1, acc.id, [
        row({ rowIndex: 1, accountId: acc.id, description: "Rule kind merchant" }),
        row({
          rowIndex: 2,
          accountId: acc.id,
          description: "Rule kind merchant",
          kindSource: "user",
        }),
        row({ rowIndex: 3, accountId: acc.id, description: "Rule category merchant" }),
      ]);
      expect(result.rows[0]).toMatchObject({ kind: "income", kindSource: "rule" });
      expect(result.rows[1]).toMatchObject({ kind: "expense", kindSource: "user" });
      expect(result.rows[2]).toMatchObject({ kind: "expense", kindSource: "sign" });
    } finally {
      await pg.owner.query("DELETE FROM rules WHERE id = ANY($1::bigint[])", [
        [kindRule, categoryRule],
      ]);
    }
  });

  it("resolves valid and unknown category ids", async () => {
    const acc = await account("leumi", "preview-categories");
    const categoryId = await expenseCategoryId();
    const result = await previewImport(1, acc.id, [
      row({
        rowIndex: 1,
        accountId: acc.id,
        description: "Categorized shop",
        categoryId,
        categorySource: "user",
      }),
      row({
        rowIndex: 2,
        accountId: acc.id,
        description: "Unknown category shop",
        categoryId: 999_999,
        categorySource: "user",
      }),
    ]);
    expect(result.rows[0].categoryId).toBe(categoryId);
    expect(result.rows[0].categorySource).toBe("user");
    expect(result.rows[1].reasons.map((r) => r.code)).toContain("categoryUnknown");
  });
});
