import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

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

let _getDb: typeof import("@/server/db/index").getDb;
let resolveAccount: typeof import("@/server/db/queries/accounts").resolveAccount;
let getAllCategories: typeof import("@/server/db/queries/categories").getAllCategories;
let previewImport: typeof import("@/server/lib/import/preview").previewImport;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-preview-mock-"));
  _getDb = (await import("@/server/db/index")).getDb;
  ({ resolveAccount } = await import("@/server/db/queries/accounts"));
  ({ getAllCategories } = await import("@/server/db/queries/categories"));
  ({ previewImport } = await import("@/server/lib/import/preview"));
});

describe("preview mocked decision fallbacks", () => {
  it("uses fallbacks for a decision with no source or confidence", () => {
    const acc = resolveAccount(1, {
      provider: "leumi",
      kind: "bank",
      number: "preview-mock",
      label: "Preview mock",
      create: true,
    })!.account;
    const category = getAllCategories(1, "expense")[0];
    state.decisions = new Map([[0, { rowIndex: 0, categoryId: category.id, alternatives: [] }]]);
    const result = previewImport(1, acc.id, [
      {
        rowIndex: 1,
        date: "2024-10-10",
        processedDate: "2024-10-10",
        description: "Mock decision row",
        amount: 100,
        kind: "expense",
        signedAmount: -100,
        refund: false,
        accountId: acc.id,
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
      },
    ]);
    expect(result.rows[0].categoryId).toBe(category.id);
    expect(result.rows[0].categorySource).toBe("none");
    expect(result.rows[0].confidence).toBe(0.42);
  });

  it("falls back to the row confidence when there is no decision at all", () => {
    const acc = resolveAccount(1, {
      provider: "leumi",
      kind: "bank",
      number: "preview-mock-empty",
      label: "Preview mock empty",
      create: true,
    })!.account;
    state.decisions = new Map();
    const result = previewImport(1, acc.id, [
      {
        rowIndex: 1,
        date: "2024-10-11",
        processedDate: "2024-10-11",
        description: "No decision row",
        amount: 50,
        kind: "expense",
        signedAmount: -50,
        refund: false,
        accountId: acc.id,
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
      },
    ]);
    expect(result.rows[0].confidence).toBe(0.33);
    expect(result.rows[0].categoryId).toBeNull();
  });
});
