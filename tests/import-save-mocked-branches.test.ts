import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import type { NormalizedRow } from "@/lib/import/types";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";
import type { SqlValue } from "@penny/db";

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
    getImportBatch: (
      workspaceId: number,
      id: number,
      client?: Parameters<typeof actual.getImportBatch>[2],
    ) => (state.getBatchNull ? null : actual.getImportBatch(workspaceId, id, client)),
    learnMerchantMemoryForBatch: (
      ...args: Parameters<typeof actual.learnMerchantMemoryForBatch>
    ) => {
      if (state.learnThrows) throw state.learnThrows;
      return actual.learnMerchantMemoryForBatch(...args);
    },
  };
});

let pg: TestDatabase;
let saveImport: typeof import("@/server/lib/import/save").saveImport;
let categoryId = 0;

beforeAll(async () => {
  pg = await createTestDatabase("penny_save_mock");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Save', 'save') ON CONFLICT DO NOTHING",
  );
  const category = await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES (1, 'Groceries', '#000000', 'expense') RETURNING id::text AS id`,
  );
  categoryId = Number(category.rows[0].id);
  ({ saveImport } = await import("@/server/lib/import/save"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

afterEach(() => {
  state.decisions = null;
  state.match = null;
  state.getBatchNull = false;
  state.learnThrows = null;
});

let counter = 0;
async function account() {
  counter += 1;
  const result = await pg.owner.query(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES (1, 'leumi', 'bank', $1, $2, 'ILS') RETURNING id::text AS id, provider`,
    [`mock-${counter}`, `Mock ${counter}`],
  );
  return { id: Number(result.rows[0].id), provider: result.rows[0].provider as string };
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

async function errorOf(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (error) {
    return error as { status?: number; code?: string };
  }
  throw new Error("expected the call to throw");
}

const first = async (sql: string, params: SqlValue[] = []) =>
  (await pg.owner.query(sql, params)).rows[0];

describe("saveImport mocked decision and failure branches", () => {
  it("writes a decision whose source is ai", async () => {
    const acc = await account();
    state.decisions = new Map([
      [
        0,
        {
          rowIndex: 0,
          categoryId,
          source: "ai",
          confidence: 0.6,
          alternatives: [],
        },
      ],
    ]);
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "AI source row" })],
    });
    const stored = await first(
      `SELECT category_id::text AS "categoryId", category_source AS source, category_origin AS origin
         FROM transactions WHERE import_batch_id = $1`,
      [saved.batchId],
    );
    expect(Number(stored.categoryId)).toBe(categoryId);
    expect(stored).toMatchObject({ source: "ai", origin: "ai" });
  });

  it("falls back to no category origin when a decision has no source", async () => {
    const acc = await account();
    state.decisions = new Map([[0, { rowIndex: 0, categoryId, alternatives: [] }]]);
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "No source row" })],
    });
    const stored = await first(
      `SELECT category_id::text AS "categoryId", category_source AS source, category_origin AS origin
         FROM transactions WHERE import_batch_id = $1`,
      [saved.batchId],
    );
    expect(Number(stored.categoryId)).toBe(categoryId);
    expect(stored).toMatchObject({ source: null, origin: "none" });
  });

  it("records a duplicate match without a matched id", async () => {
    const acc = await account();
    state.match = [{ status: "duplicate", matchedId: null, score: 80 }];
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Duplicate without id" })],
    });
    expect(saved).toMatchObject({ added: 0, duplicates: 1 });
    expect(
      await first(
        "SELECT status, reason_code AS code, reason_detail AS detail FROM import_batch_rows WHERE batch_id = $1",
        [saved.batchId],
      ),
    ).toEqual({ status: "duplicate", code: "duplicate", detail: null });
  });

  it("reports a non-Error post-commit failure", async () => {
    const acc = await account();
    state.learnThrows = "boom";
    const error = await errorOf(() =>
      saveImport({
        workspaceId: 1,
        accountId: acc.id,
        origin: "upload",
        rows: [row(acc.id, { description: "Non error failure" })],
        clientToken: "mock-non-error-post-commit",
      }),
    );
    expect(error.status).toBe(503);
    const batch = await first(
      "SELECT post_commit_status AS status, post_commit_error AS error FROM import_batches WHERE client_token = $1",
      ["mock-non-error-post-commit"],
    );
    expect(batch).toEqual({ status: "failed", error: "post-commit failed" });
  });

  it("falls back to counts when the committed batch read returns null", async () => {
    const acc = await account();
    state.getBatchNull = true;
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Null batch row" })],
    });
    expect(saved).toMatchObject({ added: 1, duplicates: 0, skipped: 0, errors: 0 });
  });

  it("falls back to the existing batch in a replay when the batch read returns null", async () => {
    const acc = await account();
    state.getBatchNull = true;
    const firstRun = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Null replay row" })],
      clientToken: "mock-null-replay",
    });
    const replay = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [],
      clientToken: "mock-null-replay",
    });
    expect(replay.batchId).toBe(firstRun.batchId);
    expect(replay.added).toBe(firstRun.added);
  });
});
