import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NormalizedRow } from "@/lib/import/types";

const state = vi.hoisted(() => ({
  decisions: null as null | Map<number, unknown>,
  match: null as null | { status: string; matchedId: number | null; score: number }[],
  getBatchNull: false,
  learnThrows: null as unknown,
}));

vi.mock("@/server/lib/import/categorize", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/import/categorize")>();
  return {
    ...actual,
    categorizeImportRows: (...args: Parameters<typeof actual.categorizeImportRows>) =>
      state.decisions ?? actual.categorizeImportRows(...args),
  };
});

vi.mock("@/lib/import/dedupe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/import/dedupe")>();
  return {
    ...actual,
    matchStored: (...args: Parameters<typeof actual.matchStored>) =>
      state.match ?? actual.matchStored(...args),
  };
});

vi.mock("@/server/db/queries/imports", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/queries/imports")>();
  return {
    ...actual,
    getImportBatch: (workspaceId: number, id: number) =>
      state.getBatchNull ? null : actual.getImportBatch(workspaceId, id),
    learnMerchantMemoryForBatch: (
      ...args: Parameters<typeof actual.learnMerchantMemoryForBatch>
    ) => {
      if (state.learnThrows) throw state.learnThrows;
      return actual.learnMerchantMemoryForBatch(...args);
    },
  };
});

let getDb: typeof import("@/server/db/index").getDb;
let resolveAccount: typeof import("@/server/db/queries/accounts").resolveAccount;
let saveImport: typeof import("@/server/lib/import/save").saveImport;
let getAllCategories: typeof import("@/server/db/queries/categories").getAllCategories;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-save-mock-"));
  getDb = (await import("@/server/db/index")).getDb;
  ({ resolveAccount } = await import("@/server/db/queries/accounts"));
  ({ saveImport } = await import("@/server/lib/import/save"));
  ({ getAllCategories } = await import("@/server/db/queries/categories"));
});

afterEach(() => {
  state.decisions = null;
  state.match = null;
  state.getBatchNull = false;
  state.learnThrows = null;
});

let counter = 0;
function account() {
  counter += 1;
  return resolveAccount(1, {
    provider: "leumi",
    kind: "bank",
    number: `mock-${counter}`,
    label: `Mock ${counter}`,
    create: true,
  })!.account;
}

const row = (accountId: number, overrides: Record<string, unknown> = {}): NormalizedRow => ({
  rowIndex: 1,
  date: "2024-09-09",
  processedDate: "2024-09-09",
  description: "Mock row",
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
  confidence: 0.9,
  reasons: [],
  ...overrides,
});

const errorOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error as { status?: number; code?: string };
  }
  throw new Error("expected the call to throw");
};

describe("saveImport mocked decision and failure branches", () => {
  it("writes a decision whose source is ai", () => {
    const acc = account();
    const category = getAllCategories(1, "expense")[0];
    state.decisions = new Map([
      [
        0,
        {
          rowIndex: 0,
          categoryId: category.id,
          source: "ai",
          confidence: 0.6,
          alternatives: [],
        },
      ],
    ]);
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "AI source row" })],
    });
    expect(
      getDb()
        .prepare(
          "SELECT category_id AS categoryId, category_source AS source, category_origin AS origin FROM transactions WHERE import_batch_id = ?",
        )
        .get(saved.batchId),
    ).toEqual({ categoryId: category.id, source: "ai", origin: "ai" });
  });

  it("falls back to no category origin when a decision has no source", () => {
    const acc = account();
    const category = getAllCategories(1, "expense")[0];
    state.decisions = new Map([[0, { rowIndex: 0, categoryId: category.id, alternatives: [] }]]);
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "No source row" })],
    });
    expect(
      getDb()
        .prepare(
          "SELECT category_id AS categoryId, category_source AS source, category_origin AS origin FROM transactions WHERE import_batch_id = ?",
        )
        .get(saved.batchId),
    ).toEqual({ categoryId: category.id, source: null, origin: "none" });
  });

  it("records a duplicate match without a matched id", () => {
    const acc = account();
    state.match = [{ status: "duplicate", matchedId: null, score: 80 }];
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Duplicate without id" })],
    });
    expect(saved).toMatchObject({ added: 0, duplicates: 1 });
    expect(
      getDb()
        .prepare(
          "SELECT status, reason_code AS code, reason_detail AS detail FROM import_batch_rows WHERE batch_id = ?",
        )
        .get(saved.batchId),
    ).toEqual({ status: "duplicate", code: "duplicate", detail: null });
  });

  it("reports a non-Error post-commit failure", () => {
    const acc = account();
    state.learnThrows = "boom";
    const error = errorOf(() =>
      saveImport({
        workspaceId: 1,
        accountId: acc.id,
        origin: "upload",
        rows: [row(acc.id, { description: "Non error failure" })],
        clientToken: "mock-non-error-post-commit",
      }),
    );
    expect(error.status).toBe(503);
    const batch = getDb()
      .prepare(
        "SELECT post_commit_status AS status, post_commit_error AS error FROM import_batches WHERE client_token = ?",
      )
      .get("mock-non-error-post-commit") as { status: string; error: string };
    expect(batch).toEqual({ status: "failed", error: "post-commit failed" });
  });

  it("falls back to counts when the committed batch read returns null", () => {
    const acc = account();
    state.getBatchNull = true;
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Null batch row" })],
    });
    expect(saved).toMatchObject({ added: 1, duplicates: 0, skipped: 0, errors: 0 });
  });

  it("falls back to the existing batch in a replay when the batch read returns null", () => {
    const acc = account();
    state.getBatchNull = true;
    const first = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Null replay row" })],
      clientToken: "mock-null-replay",
    });
    const replay = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [],
      clientToken: "mock-null-replay",
    });
    expect(replay.batchId).toBe(first.batchId);
    expect(replay.added).toBe(first.added);
  });
});
