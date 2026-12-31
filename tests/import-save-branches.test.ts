import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NormalizedRow } from "@/lib/import/types";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";
import type { SqlValue } from "@penny/db";

let pg: TestDatabase;
let saveImport: typeof import("@/server/lib/import/save").saveImport;
let deleteImportBatch: typeof import("@/server/db/queries/imports").deleteImportBatch;
let getImportBatch: typeof import("@/server/db/queries/imports").getImportBatch;
let getBatchByClientToken: typeof import("@/server/db/queries/imports").getBatchByClientToken;
let createImportBatch: typeof import("@/server/db/queries/imports").createImportBatch;
let setWorkspaceSetting: typeof import("@penny/db").setWorkspaceSetting;
let createReceipt: typeof import("@penny/db").createReceipt;
let listReceipts: typeof import("@penny/db").listReceipts;
let receiptPathFor: typeof import("@penny/db").receiptPathFor;
let getAllCategories: typeof import("@penny/db").listImportCategories;
let computeDedupHash: typeof import("@/server/lib/dedup").computeDedupHash;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-save-branch-"));
  pg = await createTestDatabase("penny_save_br");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Save', 'save') ON CONFLICT DO NOTHING",
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, 'Groceries', '#000000', 'expense'), (1, 'Salary', '#000000', 'income')
     ON CONFLICT DO NOTHING`,
  );
  // Legacy job queue and workspace resolution still use the SQLite demo row.
  (await import("@/server/db")).getDb();
  ({ saveImport } = await import("@/server/lib/import/save"));
  ({ deleteImportBatch, getImportBatch, getBatchByClientToken, createImportBatch } =
    await import("@/server/db/queries/imports"));
  ({ setWorkspaceSetting } = await import("@penny/db"));
  ({
    createReceipt,
    listReceipts,
    receiptPathFor,
    listImportCategories: getAllCategories,
  } = await import("@penny/db"));
  ({ computeDedupHash } = await import("@/server/lib/dedup"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await pg.owner.query("DELETE FROM rules WHERE workspace_id = 1");
  await pg.owner.query(
    "DELETE FROM workspace_settings WHERE workspace_id = 1 AND key = 'backend_v2'",
  );
  await pg.owner.query("DELETE FROM jobs WHERE workspace_id = 1");
});

let counter = 0;
async function account(provider = "leumi") {
  counter += 1;
  const kind = provider === "manual" || provider === "cash" ? "other" : "bank";
  const result = await pg.owner.query(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES (1, $1, $2, $3, $4, 'ILS') RETURNING id::text AS id, provider, number, kind`,
    [provider, kind, `save-${counter}`, `Save ${counter}`],
  );
  return {
    id: Number(result.rows[0].id),
    provider: result.rows[0].provider as string,
    number: result.rows[0].number as string,
    kind: result.rows[0].kind as string,
  };
}

const row = (accountId: number, overrides: Record<string, unknown> = {}): NormalizedRow => ({
  rowIndex: 1,
  date: "2024-05-05",
  processedDate: "2024-05-05",
  description: "Branch save row",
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

async function insertStored(input: {
  accountId: number;
  accountNumber: string;
  date: string;
  description: string;
  amount: number;
  provider?: string;
  dedupHash?: string;
  dedupSequence?: number;
}) {
  const run = await pg.owner.query(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, $1, 'completed', '1970-01-01', '2026-01-01') RETURNING id::text AS id`,
    [input.provider ?? "leumi"],
  );
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, account_id, date, processed_date, original_amount,
        original_currency, charged_amount, description, type, status, provider, sync_run_id,
        dedup_hash, dedup_sequence, kind)
     VALUES (1, $1, $2, $3, $3, $4, 'ILS', $4, $5, 'normal', 'completed', $6, $7, $8, $9, 'expense')`,
    [
      input.accountNumber,
      input.accountId,
      input.date,
      input.amount,
      input.description,
      input.provider ?? "leumi",
      Number(run.rows[0].id),
      input.dedupHash ?? `stored-${input.accountId}-${input.date}-${input.description}`,
      input.dedupSequence ?? 0,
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

const query = (sql: string, params: SqlValue[] = []) => pg.owner.query(sql, params);
const first = async (sql: string, params: SqlValue[] = []) => (await query(sql, params)).rows[0];

describe("saveImport guard branches", () => {
  it("requires an account", async () => {
    const error = await errorOf(() =>
      saveImport({ workspaceId: 1, accountId: 999_999, origin: "upload", rows: [] }),
    );
    expect(error.status).toBe(400);
    expect(error.code).toBe("accountMissing");
  });

  it("rejects a resume for a missing, undone or other-account batch", async () => {
    const firstAcc = await account();
    const second = await account();
    const missing = await errorOf(() =>
      saveImport({
        workspaceId: 1,
        accountId: firstAcc.id,
        origin: "upload",
        rows: [],
        resumeBatchId: 999_999,
      }),
    );
    expect(missing.status).toBe(404);

    const saved = await saveImport({
      workspaceId: 1,
      accountId: firstAcc.id,
      origin: "upload",
      rows: [],
    });
    const mismatch = await errorOf(() =>
      saveImport({
        workspaceId: 1,
        accountId: second.id,
        origin: "upload",
        rows: [],
        resumeBatchId: saved.batchId,
      }),
    );
    expect(mismatch.status).toBe(400);
    expect(mismatch.code).toBe("batchAccountMismatch");

    await deleteImportBatch(1, saved.batchId);
    const undone = await errorOf(() =>
      saveImport({
        workspaceId: 1,
        accountId: firstAcc.id,
        origin: "upload",
        rows: [],
        resumeBatchId: saved.batchId,
      }),
    );
    expect(undone.status).toBe(409);
    expect(undone.code).toBe("importUndone");
  });

  it("rejects a client token whose batch was undone", async () => {
    const acc = await account();
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [],
      clientToken: "save-undone-token",
    });
    await deleteImportBatch(1, saved.batchId);
    const error = await errorOf(() =>
      saveImport({
        workspaceId: 1,
        accountId: acc.id,
        origin: "upload",
        rows: [],
        clientToken: "save-undone-token",
      }),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("importUndone");
  });

  it("replays a completed client token and resumes a null-account batch", async () => {
    const acc = await account();
    const firstRun = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id)],
      clientToken: "save-replay-complete",
    });
    const replay = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [],
      clientToken: "save-replay-complete",
    });
    expect(replay.batchId).toBe(firstRun.batchId);
    expect(replay.added).toBe(firstRun.added);

    const legacyBatch = await createImportBatch({
      workspaceId: 1,
      accountId: null,
      syncRunId: null,
      origin: "upload",
      postCommitStatus: "completed",
    });
    const resumed = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [],
      resumeBatchId: legacyBatch,
    });
    expect(resumed.batchId).toBe(legacyBatch);
  });

  it("resumes a tokenless retry when the post-commit pass is unfinished", async () => {
    const acc = await account();
    const firstRun = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id)],
      fileSha256: "save-unfinished-sha",
    });
    await query("UPDATE import_batches SET post_commit_status = 'failed' WHERE id = $1", [
      firstRun.batchId,
    ]);
    const retry = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id)],
      fileSha256: "save-unfinished-sha",
    });
    expect(retry.batchId).toBe(firstRun.batchId);
    expect((await getImportBatch(1, firstRun.batchId))?.postCommitStatus).toBe("completed");
  });

  it("rejects an already-imported completed file unless forced or allowed", async () => {
    const acc = await account();
    const firstRun = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id)],
      fileSha256: "save-completed-sha",
    });
    expect(firstRun.added).toBe(1);

    const error = await errorOf(() =>
      saveImport({
        workspaceId: 1,
        accountId: acc.id,
        origin: "upload",
        rows: [row(acc.id)],
        fileSha256: "save-completed-sha",
      }),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("alreadyImported");

    const allowed = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id)],
      fileSha256: "save-completed-sha",
      allowAlreadyImported: true,
    });
    expect(allowed.added).toBe(0);
    expect(allowed.duplicates).toBe(1);
  });
});

describe("saveImport row rules and provider branches", () => {
  it("applies a rule kind unless the user set the kind", async () => {
    const acc = await account();
    await insertRule("Rule save merchant", "income", null);
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, { rowIndex: 1, description: "Rule save merchant", kindSource: "sign" }),
        row(acc.id, { rowIndex: 2, description: "Rule save merchant user", kindSource: "user" }),
      ],
    });
    expect(saved.added).toBe(2);
    const rows = (
      await query(
        `SELECT description, kind, charged_amount::text AS amount, kind_source AS "kindSource"
           FROM transactions WHERE import_batch_id = $1 ORDER BY import_row_index`,
        [saved.batchId],
      )
    ).rows as { description: string; kind: string; amount: string; kindSource: string }[];
    expect(rows[0]).toMatchObject({ kind: "income", kindSource: "rule" });
    expect(Number(rows[0].amount)).toBe(100);
    expect(rows[1]).toMatchObject({ kind: "expense", kindSource: "user" });
    expect(Number(rows[1].amount)).toBe(-100);
  });

  it("treats a manual account as cash and stores user memo source", async () => {
    const manual = await account("manual");
    const saved = await saveImport({
      workspaceId: 1,
      accountId: manual.id,
      origin: "upload",
      rows: [row(manual.id, { description: "Manual shop" })],
    });
    expect(saved.added).toBe(1);
    expect(
      await first(
        'SELECT provider, origin, memo_source AS "memoSource" FROM transactions WHERE import_batch_id = $1',
        [saved.batchId],
      ),
    ).toEqual({ provider: "cash", origin: "manual", memoSource: "user" });
  });

  it("uses file or user memo source for a regular account", async () => {
    const acc = await account();
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, { rowIndex: 1, description: "No memo shop" }),
        row(acc.id, { rowIndex: 2, description: "Memo shop", memo: "note" }),
      ],
    });
    const rows = (
      await query(
        `SELECT description, memo_source AS "memoSource" FROM transactions
          WHERE import_batch_id = $1 ORDER BY import_row_index`,
        [saved.batchId],
      )
    ).rows;
    expect(rows).toEqual([
      { description: "No memo shop", memoSource: "file" },
      { description: "Memo shop", memoSource: "user" },
    ]);
  });

  it("stores fallbacks for a missing original amount, currency and processed date", async () => {
    const acc = await account();
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, {
          description: "Fallback shop",
          originalAmount: null,
          originalCurrency: null,
          processedDate: "",
        }),
      ],
    });
    const stored = await first(
      `SELECT original_amount::text AS amount, original_currency AS currency,
              processed_date::text AS "processedDate", charged_currency AS "chargedCurrency"
         FROM transactions WHERE import_batch_id = $1`,
      [saved.batchId],
    );
    expect(Number(stored.amount)).toBe(-100);
    expect(stored).toMatchObject({
      currency: "ILS",
      processedDate: "2024-05-05",
      chargedCurrency: "ILS",
    });
  });

  it("marks installment rows and normal rows", async () => {
    const acc = await account();
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, {
          rowIndex: 1,
          description: "Installment shop",
          installmentNumber: 1,
          installmentTotal: 2,
        }),
        row(acc.id, {
          rowIndex: 2,
          description: "Single shop",
          installmentNumber: 1,
          installmentTotal: 1,
        }),
      ],
    });
    const types = (
      await query(
        "SELECT type FROM transactions WHERE import_batch_id = $1 ORDER BY import_row_index",
        [saved.batchId],
      )
    ).rows as { type: string }[];
    expect(types.map((entry) => entry.type)).toEqual(["installments", "normal"]);
  });

  it("saves a transfer and a user category", async () => {
    const acc = await account();
    const categories = await getAllCategories(pg.owner, "1", { leavesOnly: true });
    const category = categories.find((c) => c.kind === "expense")!;
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, {
          rowIndex: 1,
          description: "Transfer row",
          kind: "transfer",
          signedAmount: -50,
        }),
        row(acc.id, {
          rowIndex: 2,
          description: "User category row",
          categoryId: category.id,
          categorySource: "user",
        }),
      ],
    });
    const rows = (
      await query(
        `SELECT kind, category_id::text AS "categoryId", category_source AS "categorySource",
                category_origin AS "categoryOrigin"
           FROM transactions WHERE import_batch_id = $1 ORDER BY import_row_index`,
        [saved.batchId],
      )
    ).rows as {
      kind: string;
      categoryId: string | null;
      categorySource: string | null;
      categoryOrigin: string;
    }[];
    expect(rows[0]).toMatchObject({
      kind: "transfer",
      categoryId: null,
      categorySource: null,
      categoryOrigin: "none",
    });
    expect(Number(rows[1].categoryId)).toBe(category.id);
    expect(rows[1]).toMatchObject({
      kind: "expense",
      categorySource: "user",
      categoryOrigin: "user",
    });
  });

  it("handles an unknown category id as a non-fatal warning", async () => {
    const acc = await account();
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Unknown category row", categoryId: 999_999 })],
    });
    expect(saved.added).toBe(1);
    expect(saved.errors).toBe(0);
    expect(
      await first(
        `SELECT category_id::text AS "categoryId" FROM transactions WHERE import_batch_id = $1`,
        [saved.batchId],
      ),
    ).toEqual({ categoryId: null });
  });

  it("stores a balance with and without a previous snapshot", async () => {
    const noPrevious = await account();
    const firstSave = await saveImport({
      workspaceId: 1,
      accountId: noPrevious.id,
      origin: "upload",
      rows: [row(noPrevious.id, { description: "Balance row" })],
      balance: { value: 500, asOf: "2024-06-01" },
    });
    const firstBatch = await getImportBatch(1, firstSave.batchId);
    expect(firstBatch).toMatchObject({ balanceValue: null });
    expect(JSON.parse(firstBatch!.balanceAsOf!)).toEqual({
      hadPrevious: false,
      asOf: null,
      source: null,
      wroteAsOf: "2024-06-01",
      wroteSource: "file",
    });

    const withPrevious = await account();
    await query(
      `INSERT INTO account_balances
         (workspace_id, provider, account_number, account_id, balance, source, as_of)
       VALUES (1, $1, $2, $3, 800, 'manual', '2024-01-01')`,
      [withPrevious.provider, withPrevious.number, withPrevious.id],
    );
    const second = await saveImport({
      workspaceId: 1,
      accountId: withPrevious.id,
      origin: "upload",
      rows: [row(withPrevious.id, { description: "Balance row two" })],
      balance: { value: 700, asOf: "2024-06-02" },
    });
    const batch = await getImportBatch(1, second.batchId);
    expect(batch?.balanceValue).toBe(800);
    expect(JSON.parse(batch!.balanceAsOf!)).toEqual({
      hadPrevious: true,
      asOf: "2024-01-01",
      source: "manual",
      wroteAsOf: "2024-06-02",
      wroteSource: "file",
    });
    expect(
      Number(
        (
          await first(
            "SELECT balance::text AS balance FROM account_balances WHERE account_id = $1",
            [withPrevious.id],
          )
        )?.balance,
      ),
    ).toBe(700);
  });

  it("records a fatal row without inserting a transaction", async () => {
    const acc = await account();
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "" })],
    });
    expect(saved).toMatchObject({ added: 0, errors: 1 });
    expect(
      await first("SELECT status, reason_code AS code FROM import_batch_rows WHERE batch_id = $1", [
        saved.batchId,
      ]),
    ).toEqual({ status: "error", code: "descriptionMissing" });
  });

  it("keeps a dictionary category but leaves the legacy category source empty", async () => {
    const acc = await account();
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "שופרסל" })],
    });
    const stored = await first(
      `SELECT category_id::text AS "categoryId", category_source AS source, category_origin AS origin
         FROM transactions WHERE import_batch_id = $1`,
      [saved.batchId],
    );
    expect(stored.categoryId).not.toBeNull();
    expect(stored.source).toBeNull();
    expect(stored.origin).toBe("dictionary");
  });

  it("accepts an empty row list and still records the batch", async () => {
    const acc = await account();
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [],
    });
    expect(saved).toMatchObject({ added: 0, duplicates: 0, skipped: 0, errors: 0 });
    expect((await getImportBatch(1, saved.batchId))?.status).toBe("saved");
  });
});

describe("saveImport dedupe and insertion branches", () => {
  it("skips a possible duplicate unless the user asks to include it", async () => {
    const acc = await account();
    await insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-04",
      description: "Coffee Shop TLV",
      amount: -100,
    });
    const skipped = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Coffee Shop TLV Center" })],
    });
    expect(skipped).toMatchObject({ added: 0, skipped: 1 });

    const included = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Coffee Shop TLV Center" })],
      includePossible: true,
    });
    expect(included.added).toBe(1);
    expect(
      await first(
        `SELECT status, reason_code AS "reasonCode" FROM import_batch_rows
          WHERE batch_id = $1 ORDER BY id DESC LIMIT 1`,
        [included.batchId],
      ),
    ).toEqual({ status: "added", reasonCode: "possibleDuplicate" });
  });

  it("reports a stored identical row as a duplicate", async () => {
    const acc = await account();
    await insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-05",
      description: "Same stored row",
      amount: -100,
    });
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Same stored row" })],
    });
    expect(saved).toMatchObject({ added: 0, duplicates: 1 });
  });

  it("counts an insert conflict as a duplicate", async () => {
    const acc = await account();
    const dedupHash = computeDedupHash({
      accountNumber: acc.number,
      date: "2024-08-08",
      originalAmount: -100,
      originalCurrency: "ILS",
      description: "Conflict row",
      accountIdentity: `${acc.id}:${acc.provider}`,
    });
    await insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2020-01-01",
      description: "Conflict row",
      amount: -100,
      dedupHash,
      dedupSequence: 0,
    });
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, {
          date: "2024-08-08",
          description: "Conflict row",
          originalAmount: -100,
        }),
      ],
    });
    expect(saved).toMatchObject({ added: 0, duplicates: 1 });
  });

  it("uses the highest stored sequence for identical hashes", async () => {
    const acc = await account();
    await insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-05",
      description: "Sequence one",
      amount: -100,
      dedupHash: "shared-sequence-hash",
      dedupSequence: 10,
    });
    await insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-05",
      description: "Sequence two",
      amount: -100,
      dedupHash: "shared-sequence-hash",
      dedupSequence: 1,
    });
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "New sequence row" })],
    });
    expect(saved.added).toBe(1);
  });
});

describe("saveImport backend post-commit branches", () => {
  it("enqueues a normal job when the backend is on", async () => {
    const acc = await account();
    await setWorkspaceSetting(pg.owner, "1", "backend_v2", "on");
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Backend on row" })],
    });
    expect(saved.added).toBe(1);
    const rows = await pg.owner.all<{ type: string; shadow: number }>(
      "SELECT type, shadow::int AS shadow FROM jobs WHERE workspace_id = 1 AND type = 'import.finalize'",
    );
    expect(rows).toEqual([{ type: "import.finalize", shadow: 0 }]);
  });

  it("does not enqueue for an empty batch even when the backend is on", async () => {
    const acc = await account();
    await setWorkspaceSetting(pg.owner, "1", "backend_v2", "on");
    await saveImport({ workspaceId: 1, accountId: acc.id, origin: "upload", rows: [] });
    const jobs = await pg.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM jobs WHERE workspace_id = 1 AND type = 'import.finalize'",
    );
    expect(Number(jobs?.n ?? 0)).toBe(0);
  });

  it("enqueues a shadow job and skips it when there are no added rows", async () => {
    const acc = await account();
    await setWorkspaceSetting(pg.owner, "1", "backend_v2", "shadow");
    await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Backend shadow row" })],
    });
    const shadowJobs = await pg.owner.all<{ shadow: number }>(
      "SELECT shadow::int AS shadow FROM jobs WHERE workspace_id = 1 AND type = 'import.finalize'",
    );
    expect(shadowJobs).toEqual([{ shadow: 1 }]);

    await saveImport({ workspaceId: 1, accountId: acc.id, origin: "upload", rows: [] });
    const jobs = await pg.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM jobs WHERE workspace_id = 1 AND type = 'import.finalize'",
    );
    expect(Number(jobs?.n ?? 0)).toBe(1);
  });

  it("reports post-commit failure and persists the failed status", async () => {
    const acc = await account();
    await setWorkspaceSetting(pg.owner, "1", "backend_v2", "on");
    await pg.owner.query(
      `CREATE OR REPLACE FUNCTION penny_fail_import_finalize() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF NEW.type = 'import.finalize' THEN RAISE EXCEPTION 'job insert failed'; END IF;
         RETURN NEW;
       END $$`,
    );
    await pg.owner.query("DROP TRIGGER IF EXISTS fail_import_finalize_job ON jobs");
    await pg.owner.query(
      "CREATE TRIGGER fail_import_finalize_job BEFORE INSERT ON jobs FOR EACH ROW EXECUTE FUNCTION penny_fail_import_finalize()",
    );
    try {
      const error = await errorOf(() =>
        saveImport({
          workspaceId: 1,
          accountId: acc.id,
          origin: "upload",
          rows: [row(acc.id, { description: "Post commit failure row" })],
          clientToken: "save-postcommit-failure",
        }),
      );
      expect(error.status).toBe(503);
      expect(error.code).toBe("postCommitIncomplete");
    } finally {
      await pg.owner.query("DROP TRIGGER IF EXISTS fail_import_finalize_job ON jobs");
    }
    const batch = await getBatchByClientToken(1, "save-postcommit-failure");
    expect(batch?.postCommitStatus).toBe("failed");
    expect(batch?.postCommitError).toContain("job insert failed");
  });
});

describe("saveImport receipt cleanup", () => {
  it("deletes a receipt record and file when the import is undone", async () => {
    const acc = await account();
    const saved = await saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Receipt row" })],
    });
    const txn = (
      await query("SELECT id::text AS id FROM transactions WHERE import_batch_id = $1", [
        saved.batchId,
      ])
    ).rows[0] as { id: string };
    const receipt = await createReceipt(pg.owner, "1", Number(txn.id), {
      name: "receipt.pdf",
      mime: "application/pdf",
      size: 13,
    });
    expect(receipt).not.toBeNull();
    const file = receiptPathFor(1, receipt!)!;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "receipt bytes");
    expect(await listReceipts(pg.owner, "1", Number(txn.id))).toHaveLength(1);
    expect(fs.existsSync(file)).toBe(true);

    await deleteImportBatch(1, saved.batchId);
    expect(await listReceipts(pg.owner, "1", Number(txn.id))).toEqual([]);
    expect(fs.existsSync(file)).toBe(false);
  });
});
