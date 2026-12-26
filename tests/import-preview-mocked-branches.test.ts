import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { NormalizedRow } from "@/lib/import/types";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

const state = vi.hoisted(() => ({
  decisions: null as null | Map<number, unknown>,
}));

vi.mock("@/server/lib/import/categorize", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/import/categorize")>();
  return {
    ...actual,
    categorizeImportRows: (...args: Parameters<typeof actual.categorizeImportRows>) =>
      state.decisions ?? actual.categorizeImportRows(...args),
  };
});

let pg: TestDatabase;
let previewImport: typeof import("@/server/lib/import/preview").previewImport;
let categoryId = 0;

beforeAll(async () => {
  pg = await createTestDatabase("penny_preview_mock");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Preview', 'preview') ON CONFLICT DO NOTHING",
  );
  const cat = await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES (1, 'Groceries', '#000000', 'expense') RETURNING id::text AS id`,
  );
  categoryId = Number(cat.rows[0].id);
  ({ previewImport } = await import("@/server/lib/import/preview"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

async function createAccount(number: string, label: string) {
  const result = await pg.owner.query(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES (1, 'leumi', 'bank', $1, $2, 'ILS') RETURNING id::text AS id`,
    [number, label],
  );
  return Number(result.rows[0].id);
}

describe("preview mocked decision fallbacks", () => {
  it("uses fallbacks for a decision with no source or confidence", async () => {
    const accountId = await createAccount("preview-mock", "Preview mock");
    state.decisions = new Map([[0, { rowIndex: 0, categoryId, alternatives: [] }]]);
    const result = await previewImport(1, accountId, [
      {
        rowIndex: 1,
        date: "2024-10-10",
        processedDate: "2024-10-10",
        description: "Mock decision row",
        amount: 100,
        kind: "expense",
        signedAmount: -100,
        refund: false,
        accountId,
        categoryId: null,
        categorySource: "none",
        tags: [],
        owner: null,
        businessSharePct: 0,
        memo: null,
        originalAmount: 100,
        originalCurrency: "ILS",
        installmentNumber: null,
        installmentTotal: null,
        identifier: null,
        balance: null,
        kindSource: "sign",
        confidence: 0.42,
        reasons: [],
      } satisfies NormalizedRow,
    ]);
    expect(result.rows[0].categoryId).toBe(categoryId);
    expect(result.rows[0].categorySource).toBe("none");
    expect(result.rows[0].confidence).toBe(0.42);
  });

  it("falls back to the row confidence when there is no decision at all", async () => {
    const accountId = await createAccount("preview-mock-empty", "Preview mock empty");
    state.decisions = new Map();
    const result = await previewImport(1, accountId, [
      {
        rowIndex: 1,
        date: "2024-10-11",
        processedDate: "2024-10-11",
        description: "No decision row",
        amount: 50,
        kind: "expense",
        signedAmount: -50,
        refund: false,
        accountId,
        categoryId: null,
        categorySource: "none",
        tags: [],
        owner: null,
        businessSharePct: 0,
        memo: null,
        originalAmount: 50,
        originalCurrency: "ILS",
        installmentNumber: null,
        installmentTotal: null,
        identifier: null,
        balance: null,
        kindSource: "sign",
        confidence: 0.33,
        reasons: [],
      } satisfies NormalizedRow,
    ]);
    expect(result.rows[0].confidence).toBe(0.33);
    expect(result.rows[0].categoryId).toBeNull();
  });
});
