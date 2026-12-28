import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";
import type { SqlValue } from "@penny/db";

// L3: the import history / undo surface. Every delete path shares cleanDependencies, and a batch is
// the undo unit, so the tests cover adopted rows, group undo, balance restore and merchant forgetting.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-imports-branches-"));

let pg: TestDatabase;
let imports: typeof import("@/server/db/queries/imports");

let seq = 0;
let wsSeq = 0;

interface TxnFixture {
  account_number: string;
  account_id: number | null;
  date: string;
  processed_date: string;
  original_amount: number;
  original_currency: string;
  charged_amount: number;
  charged_currency: string;
  description: string;
  type: string;
  status: string;
  provider: string;
  kind: string;
  flow_type: string;
  origin: string;
  adopted_at: string | null;
  import_batch_id: number | null;
  import_row_index: number | null;
  category_id: number | null;
  category_origin: string;
  merchant_key: string | null;
  dedup_hash: string;
  dedup_sequence: number;
}

const txnDefaults = (): TxnFixture => ({
  account_number: "1001",
  account_id: null,
  date: "2026-01-01",
  processed_date: "2026-01-01",
  original_amount: -100,
  original_currency: "ILS",
  charged_amount: -100,
  charged_currency: "ILS",
  description: "Shop",
  type: "normal",
  status: "completed",
  provider: "hapoalim",
  kind: "expense",
  flow_type: "expense",
  origin: "file",
  adopted_at: null,
  import_batch_id: null,
  import_row_index: null,
  category_id: null,
  category_origin: "none",
  merchant_key: null,
  dedup_hash: "",
  dedup_sequence: 0,
});

async function all<T = Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = [],
): Promise<T[]> {
  return (await pg.owner.query(sql, params)).rows as T[];
}
async function one<T = Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = [],
): Promise<T | undefined> {
  return (await all<T>(sql, params))[0];
}
async function run(sql: string, params: SqlValue[] = []): Promise<number> {
  return (await pg.owner.query(sql, params)).rowCount ?? 0;
}

async function addTxn(ws: number, runId: number, overrides: Partial<TxnFixture> = {}) {
  const row = { ...txnDefaults(), ...overrides, dedup_hash: `h${++seq}` };
  const columns = Object.keys(row) as (keyof TxnFixture)[];
  const placeholders = columns.map((_, index) => `$${index + 3}`).join(", ");
  const result = await one<{ id: string }>(
    `INSERT INTO transactions (workspace_id, sync_run_id, ${columns.join(", ")})
     VALUES ($1, $2, ${placeholders}) RETURNING id::text AS id`,
    [ws, runId, ...columns.map((column) => row[column])],
  );
  return Number(result?.id ?? 0);
}

async function addAccount(
  ws: number,
  provider: string,
  kind: "bank" | "card" | "other",
  number: string,
  label: string,
  currency = "ILS",
): Promise<number> {
  const row = await one<{ id: string }>(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id`,
    [ws, provider, kind, number, label, currency],
  );
  return Number(row?.id ?? 0);
}

async function category(ws: number): Promise<number> {
  const row = await one<{ id: string }>(
    "SELECT id::text AS id FROM categories WHERE workspace_id = $1 AND kind = 'expense' LIMIT 1",
    [ws],
  );
  return Number(row?.id ?? 0);
}

async function newWorkspace(name: string): Promise<{ ws: number; runId: number }> {
  const ws = Number(
    (
      await one<{ id: string }>(
        "INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id",
        [name, `ws-${++wsSeq}-${Date.now()}`],
      )
    )?.id ?? 0,
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       ($1, 'Groceries', '#000000', 'expense'), ($1, 'Salary', '#000000', 'income')`,
    [ws],
  );
  const runId = await imports.createLegacySyncRun(ws, "statement.csv");
  return { ws, runId };
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_imports_br");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    `INSERT INTO workspaces (id, name, slug) VALUES (1, 'Prefill', 'prefill') ON CONFLICT DO NOTHING`,
  );
  await pg.owner.query(
    `SELECT setval(pg_get_serial_sequence('workspaces', 'id'), GREATEST((SELECT MAX(id) FROM workspaces), 1))`,
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, 'Groceries', '#000000', 'expense'), (1, 'Salary', '#000000', 'income')
     ON CONFLICT DO NOTHING`,
  );
  imports = await import("@/server/db/queries/imports");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("import batch history", () => {
  it("creates batches with defaults, reads every key and resolves every reference form", async () => {
    const { ws, runId } = await newWorkspace("Imports history");
    const batch = await imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: runId,
      origin: "upload",
      fileName: "a.csv",
      fileSha256: "sha-a",
      groupId: "g",
      chunkIndex: 0,
    });
    const otherRun = await imports.createLegacySyncRun(ws, null, "card");
    const syncBatch = await imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: otherRun,
      origin: "paste",
    });
    const sheetBatch = await imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: null,
      origin: "sheet",
    });
    await run("UPDATE import_batches SET legacy_sheet_import_id = 77 WHERE id = $1", [sheetBatch]);

    expect(await imports.getImportBatch(ws, batch)).toMatchObject({
      status: "saved",
      postCommitStatus: "completed",
      chunkIndex: 0,
      groupId: "g",
    });
    expect(await imports.getImportBatch(ws, 999_999)).toBeNull();
    expect(await imports.getBatchByClientToken(ws, "missing")).toBeNull();
    expect(await imports.findBatchBySyncRun(ws, 999_999)).toBeNull();
    expect(await imports.resolveBatchId(ws, batch)).toBe(batch);
    expect(await imports.resolveBatchId(ws, String(batch))).toBe(batch);
    expect(await imports.resolveBatchId(ws, `batch-${batch}`)).toBe(batch);
    expect(await imports.resolveBatchId(ws, `sync-${otherRun}`)).toBe(syncBatch);
    expect(await imports.resolveBatchId(ws, "sheet-77")).toBe(sheetBatch);
    expect(await imports.resolveBatchId(ws, 0)).toBeNull();
    expect(await imports.resolveBatchId(ws, 1.5)).toBeNull();
    expect(await imports.resolveBatchId(ws, "nope")).toBeNull();
    expect(await imports.resolveBatchId(ws, "0")).toBeNull();
    expect(await imports.resolveBatchId(ws, "sync-999999")).toBeNull();
    expect(await imports.resolveBatchId(ws, "sheet-999999")).toBeNull();
    expect(await imports.resolveBatchId(ws, 999_999)).toBeNull();
  });

  it("finalizes counts, derives failed status, tracks post-commit state and lists account labels", async () => {
    const { ws, runId } = await newWorkspace("Imports counts");
    const accountId = await addAccount(ws, "hapoalim", "bank", "1234", "Checking");
    const batch = await imports.createImportBatch({
      workspaceId: ws,
      accountId,
      syncRunId: runId,
      origin: "upload",
      groupId: "group-a",
      chunkIndex: 0,
    });
    await imports.createImportBatch({
      workspaceId: ws,
      accountId,
      syncRunId: null,
      origin: "upload",
      groupId: "group-a",
      chunkIndex: 1,
    });

    await imports.finalizeBatch(ws, batch, { added: 0, duplicates: 0, skipped: 2, errors: 1 });
    expect((await imports.getImportBatch(ws, batch))?.status).toBe("failed");
    await imports.finalizeBatch(ws, batch, { added: 1, duplicates: 0, skipped: 0, errors: 0 });
    expect((await imports.getImportBatch(ws, batch))?.status).toBe("saved");
    await imports.finalizeBatch(
      ws,
      batch,
      { added: 0, duplicates: 0, skipped: 0, errors: 0 },
      "partial",
    );
    expect((await imports.getImportBatch(ws, batch))?.status).toBe("partial");

    await imports.setBatchPostCommitStatus(ws, batch, "running");
    expect((await imports.getImportBatch(ws, batch))?.postCommitStatus).toBe("running");
    await imports.setBatchPostCommitStatus(ws, batch, "failed", "boom");
    expect(await imports.getImportBatch(ws, batch)).toMatchObject({
      postCommitStatus: "failed",
      postCommitError: "boom",
    });

    await imports.insertBatchRow({
      workspaceId: ws,
      batchId: batch,
      transactionId: null,
      rowIndex: 0,
      status: "added",
    });
    expect(await imports.listImportBatchRows(ws, batch)).toHaveLength(1);
    const listed = await imports.listImportBatches(ws, 10);
    expect(listed.find((b) => b.id === batch)).toMatchObject({
      accountLabel: "Checking",
      groupCount: 2,
    });
  });

  it("finds batches by sha with and without an account, ignoring undone batches", async () => {
    const { ws, runId } = await newWorkspace("Imports sha");
    const first = await addAccount(ws, "hapoalim", "bank", "1111", "A");
    const second = await addAccount(ws, "max", "card", "2222", "B");
    const older = await imports.createImportBatch({
      workspaceId: ws,
      accountId: first,
      syncRunId: runId,
      origin: "upload",
      fileSha256: "same",
    });
    const newer = await imports.createImportBatch({
      workspaceId: ws,
      accountId: second,
      syncRunId: null,
      origin: "upload",
      fileSha256: "same",
    });
    await run("UPDATE import_batches SET status = 'undone' WHERE id = $1", [newer]);

    expect((await imports.findBatchBySha(ws, "same"))?.id).toBe(older);
    expect((await imports.findBatchBySha(ws, "same", null))?.id).toBe(older);
    expect((await imports.findBatchBySha(ws, "same", first))?.id).toBe(older);
    expect(await imports.findBatchBySha(ws, "same", second)).toBeNull();
    expect(await imports.findBatchBySha(ws, "missing")).toBeNull();
  });

  it("relearns merchant memory for a batch, with and without hit increments", async () => {
    const { ws, runId } = await newWorkspace("Imports memory");
    const cat = await category(ws);
    const batch = await imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: runId,
      origin: "upload",
    });
    await addTxn(ws, runId, {
      import_batch_id: batch,
      description: "Supermarket Alpha",
      category_id: cat,
      category_origin: "memory",
      kind: "expense",
    });
    await addTxn(ws, runId, {
      import_batch_id: batch,
      description: "Employer",
      category_id: cat,
      category_origin: "user",
      kind: "income",
    });
    await addTxn(ws, runId, {
      import_batch_id: batch,
      description: "",
      category_id: cat,
      category_origin: "memory",
      kind: "expense",
    });

    expect(await imports.learnMerchantMemoryForBatch(ws, batch)).toBe(3);
    expect(await imports.learnMerchantMemoryForBatch(ws, batch, { incrementHits: false })).toBe(3);
    expect(await imports.learnMerchantMemoryForBatch(ws, 999_999)).toBe(0);
  });

  it("stores pending files and import profiles", async () => {
    const { ws } = await newWorkspace("Imports pending");
    const base = {
      workspaceId: ws,
      path: path.join(os.tmpdir(), `pending-${Date.now()}.csv`),
      fileName: "pending.csv",
      fileSha256: null,
      size: 10,
      mtimeMs: 1,
      detectedFormat: "csv",
      reasonCode: null,
    };
    const id = await imports.upsertPendingFile(base);
    expect(await imports.getPendingFile(ws, id)).toMatchObject({ status: "pending", size: 10 });
    expect(await imports.getPendingFile(ws, 999_999)).toBeNull();

    expect(
      await imports.upsertPendingFile({
        ...base,
        size: 20,
        fileName: "renamed.csv",
        status: "failed",
      }),
    ).toBe(id);
    expect(await imports.getPendingFile(ws, id)).toMatchObject({
      size: 20,
      fileName: "renamed.csv",
    });
    expect((await imports.listPendingFiles(ws)).some((f) => f.id === id)).toBe(true);

    await imports.setPendingStatus(ws, id, "ignored");
    expect((await imports.listPendingFiles(ws, "ignored")).some((f) => f.id === id)).toBe(true);
    expect((await imports.listPendingFiles(ws, "all")).some((f) => f.id === id)).toBe(true);

    expect(await imports.getImportProfileRow(ws, "missing")).toBeNull();
    await imports.putImportProfileRow(ws, "key", '{"a":1}');
    await imports.putImportProfileRow(ws, "key", '{"a":2}');
    expect(JSON.parse((await imports.getImportProfileRow(ws, "key"))!)).toEqual({ a: 2 });
    expect((await imports.listImportProfileRows(ws)).some((r) => r.key === "key")).toBe(true);
  });

  it("finds stored duplicate candidates through direct and legacy account identity", async () => {
    const { ws, runId } = await newWorkspace("Imports candidates");
    const account = await addAccount(ws, "hapoalim", "bank", "1234", "Main");
    const direct = await addTxn(ws, runId, {
      account_id: account,
      account_number: "1234",
      provider: "hapoalim",
      date: "2026-02-10",
      charged_amount: -40,
    });
    await addTxn(ws, runId, {
      account_id: null,
      account_number: "1234",
      provider: "hapoalim",
      date: "2026-02-11",
      charged_amount: -50,
    });
    const rows = await imports.storedImportCandidates(
      ws,
      account,
      "1234",
      "2026-02-10",
      "2026-02-12",
    );
    expect(rows.map((r) => r.id)).toContain(direct);
    expect(rows).toHaveLength(2);

    await addAccount(ws, "hapoalim", "bank", "1234", "Duplicate id", "USD");
    const unique = await imports.storedImportCandidates(
      ws,
      account,
      "1234",
      "2026-02-10",
      "2026-02-12",
    );
    expect(unique.map((r) => r.id)).toEqual([direct]);
  });
});

describe("import undo branches", () => {
  it("undoes a whole group, keeps adopted rows, cleans dependencies and restores balances", async () => {
    const { ws, runId } = await newWorkspace("Imports undo group");
    const firstAccount = await addAccount(ws, "hapoalim", "bank", "1111", "A");
    const secondAccount = await addAccount(ws, "max", "card", "2222", "B");
    const cat = await category(ws);
    const batchOne = await imports.createImportBatch({
      workspaceId: ws,
      accountId: firstAccount,
      syncRunId: runId,
      origin: "upload",
      groupId: "g",
      chunkIndex: 0,
      balanceAsOf: JSON.stringify({
        asOf: "2025-12-01",
        source: "file",
        wroteAsOf: "2026-01-15",
        wroteSource: "file",
      }),
      balanceValue: 123,
    });
    const batchTwo = await imports.createImportBatch({
      workspaceId: ws,
      accountId: secondAccount,
      syncRunId: null,
      origin: "upload",
      groupId: "g",
      chunkIndex: 1,
      balanceAsOf: "",
      balanceValue: null,
    });
    await run(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source, as_of)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [ws, "hapoalim", "1111", 999, firstAccount, "file", "2026-01-15"],
    );
    await run(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [ws, "max", "2222", 50, secondAccount, "file"],
    );

    const synced = await addTxn(ws, runId, {
      origin: "sync",
      import_batch_id: batchOne,
      merchant_key: "k1",
      description: "Synced row",
    });
    const adopted = await addTxn(ws, runId, {
      origin: "file",
      adopted_at: "2026-01-01 00:00:00",
      import_batch_id: batchTwo,
      merchant_key: "k1",
      description: "Adopted row",
    });
    const deletedFile = await addTxn(ws, runId, {
      origin: "file",
      import_batch_id: batchOne,
      merchant_key: "k2",
      description: "Delete me",
      category_id: cat,
      category_origin: "memory",
    });
    const deletedManual = await addTxn(ws, runId, {
      origin: "manual",
      import_batch_id: batchTwo,
      merchant_key: "k3",
      description: "Manual row",
    });
    await addTxn(ws, runId, {
      origin: "sync",
      merchant_key: "k1",
      description: "Outside row",
    });
    await addTxn(ws, runId, {
      origin: "sync",
      merchant_key: "k2",
      description: "Outside row with the deleted merchant",
    });

    for (const key of ["k1", "k2", "k3"]) {
      await run(
        `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
         VALUES ($1, $2, $3, 'expense', 'user')`,
        [ws, key, cat],
      );
    }
    await run(
      `INSERT INTO transaction_receipts (workspace_id, transaction_id, file_name, original_name, mime, size)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [ws, deletedFile, "receipt.pdf", "receipt.pdf", "application/pdf", 10],
    );
    await run(
      `INSERT INTO transaction_receipts (workspace_id, transaction_id, file_name, original_name, mime, size)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [ws, deletedFile, "../escape.pdf", "escape.pdf", "application/pdf", 10],
    );
    await run(
      `INSERT INTO expense_shares (workspace_id, transaction_id, person, amount)
       VALUES ($1, $2, $3, $4)`,
      [ws, deletedFile, "u1", 10],
    );
    await run(
      `INSERT INTO expense_shares (workspace_id, transaction_id, person, amount)
       VALUES ($1, $2, $3, $4)`,
      [ws, deletedManual, "u2", 20],
    );

    const result = await imports.deleteImportBatch(ws, batchOne, { group: true });

    expect(result).toMatchObject({ removed: 2, keptAdopted: 2, groupId: "g" });
    expect(result.batches).toHaveLength(2);
    expect(result.batches).toEqual(expect.arrayContaining([batchOne, batchTwo]));
    expect((await imports.getImportBatch(ws, batchOne))?.status).toBe("undone");
    expect((await imports.getImportBatch(ws, batchTwo))?.status).toBe("undone");
    const kept = await one<{ import_batch_id: string | null }>(
      "SELECT import_batch_id::text AS import_batch_id FROM transactions WHERE id = $1",
      [synced],
    );
    const keptAdopted = await one<{ import_batch_id: string | null }>(
      "SELECT import_batch_id::text AS import_batch_id FROM transactions WHERE id = $1",
      [adopted],
    );
    expect(kept?.import_batch_id).toBeNull();
    expect(keptAdopted?.import_batch_id).toBeNull();
    expect(await one("SELECT 1 FROM transactions WHERE id = $1", [deletedFile])).toBeUndefined();
    expect(await one("SELECT 1 FROM transactions WHERE id = $1", [deletedManual])).toBeUndefined();

    const restored = await one<{ balance: string; source: string; as_of: string }>(
      "SELECT balance::text AS balance, source, as_of::text AS as_of FROM account_balances WHERE account_id = $1",
      [firstAccount],
    );
    expect(Number(restored?.balance)).toBe(123);
    expect(restored).toMatchObject({ source: "file", as_of: "2025-12-01" });
    expect(
      await one("SELECT 1 FROM account_balances WHERE account_id = $1", [secondAccount]),
    ).toBeUndefined();

    const keys = (
      await all<{ merchant_key: string }>(
        "SELECT merchant_key FROM merchant_categories WHERE workspace_id = $1",
        [ws],
      )
    ).map((r) => r.merchant_key);
    expect(keys.sort()).toEqual(["k1", "k2"]);
    expect(
      await one("SELECT 1 FROM transaction_receipts WHERE transaction_id = $1", [deletedFile]),
    ).toBeUndefined();
    expect(
      await one("SELECT 1 FROM expense_shares WHERE transaction_id = $1", [deletedFile]),
    ).toBeUndefined();
    expect(
      await one("SELECT 1 FROM expense_shares WHERE transaction_id = $1", [deletedManual]),
    ).toBeUndefined();
  });

  it("inserts a restored balance when the account had none, and reads legacy plain dates", async () => {
    const { ws, runId } = await newWorkspace("Imports undo balance");
    const missingAccount = await addAccount(ws, "hapoalim", "bank", "3333", "C");
    const legacyAccount = await addAccount(ws, "hapoalim", "bank", "4444", "D");
    const emptyMetaAccount = await addAccount(ws, "hapoalim", "bank", "5555", "E");
    const insertBatch = await imports.createImportBatch({
      workspaceId: ws,
      accountId: missingAccount,
      syncRunId: runId,
      origin: "upload",
      balanceAsOf: JSON.stringify({ source: "calculated" }),
      balanceValue: 321,
    });
    const legacyBatch = await imports.createImportBatch({
      workspaceId: ws,
      accountId: legacyAccount,
      syncRunId: null,
      origin: "upload",
      balanceAsOf: "2024-05-01",
      balanceValue: 77,
    });
    const emptyMetaBatch = await imports.createImportBatch({
      workspaceId: ws,
      accountId: emptyMetaAccount,
      syncRunId: null,
      origin: "upload",
      balanceAsOf: "{}",
      balanceValue: null,
    });
    await run(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source)
       VALUES ($1, $2, $3, $4, $5, 'file')`,
      [ws, "hapoalim", "4444", 7, legacyAccount],
    );
    await run(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source)
       VALUES ($1, $2, $3, $4, $5, 'file')`,
      [ws, "hapoalim", "5555", 9, emptyMetaAccount],
    );

    await imports.deleteImportBatch(ws, insertBatch);
    await imports.deleteImportBatch(ws, legacyBatch);
    await imports.deleteImportBatch(ws, emptyMetaBatch);

    const inserted = await one<{ balance: string; source: string; as_of: string | null }>(
      "SELECT balance::text AS balance, source, as_of::text AS as_of FROM account_balances WHERE account_id = $1",
      [missingAccount],
    );
    expect(Number(inserted?.balance)).toBe(321);
    expect(inserted).toMatchObject({ source: "calculated", as_of: null });
    const legacy = await one<{ balance: string; source: string; as_of: string }>(
      "SELECT balance::text AS balance, source, as_of::text AS as_of FROM account_balances WHERE account_id = $1",
      [legacyAccount],
    );
    expect(Number(legacy?.balance)).toBe(77);
    expect(legacy).toMatchObject({ source: "file", as_of: "2024-05-01" });
    expect(
      await one("SELECT 1 FROM account_balances WHERE account_id = $1", [emptyMetaAccount]),
    ).toBeUndefined();
  });

  it("skips restoring already-undone batches and returns early without a balance snapshot", async () => {
    const { ws, runId } = await newWorkspace("Imports undo skip");
    const account = await addAccount(ws, "hapoalim", "bank", "5555", "E");
    const undone = await imports.createImportBatch({
      workspaceId: ws,
      accountId: account,
      syncRunId: runId,
      origin: "upload",
      balanceAsOf: JSON.stringify({ source: "file" }),
      balanceValue: 999,
    });
    const noAccount = await imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: null,
      origin: "upload",
      balanceAsOf: JSON.stringify({ source: "file" }),
      balanceValue: 999,
    });
    const noSnapshot = await imports.createImportBatch({
      workspaceId: ws,
      accountId: account,
      syncRunId: null,
      origin: "upload",
    });
    await run(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source)
       VALUES ($1, $2, $3, $4, $5, 'sync')`,
      [ws, "hapoalim", "5555", 5, account],
    );
    await run("UPDATE import_batches SET status = 'undone' WHERE id = $1", [undone]);

    await imports.deleteImportBatch(ws, undone);
    await imports.deleteImportBatch(ws, noAccount);
    await imports.deleteImportBatch(ws, noSnapshot);

    const row = await one<{ balance: string; source: string }>(
      "SELECT balance::text AS balance, source FROM account_balances WHERE account_id = $1",
      [account],
    );
    expect(Number(row?.balance)).toBe(5);
    expect(row?.source).toBe("sync");
    expect((await imports.getImportBatch(ws, noAccount))?.status).toBe("undone");
    expect((await imports.getImportBatch(ws, noSnapshot))?.status).toBe("undone");
  });

  it("handles missing batches, adopted-only batches and exported dependency cleanups", async () => {
    const { ws, runId } = await newWorkspace("Imports undo empty");
    expect(await imports.deleteImportBatch(ws, 999_999)).toEqual({
      removed: 0,
      keptAdopted: 0,
      batches: [],
      groupId: null,
      balanceWarning: null,
    });
    const batch = await imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: runId,
      origin: "upload",
    });
    await addTxn(ws, runId, {
      origin: "sync",
      import_batch_id: batch,
      description: "Adopted elsewhere",
    });
    expect(await imports.deleteImportBatch(ws, batch)).toMatchObject({
      removed: 0,
      keptAdopted: 1,
    });
    await imports.cleanDependencies(ws, []);
  });

  it("deletes, hides or reports missing per-row transactions", async () => {
    const { ws, runId } = await newWorkspace("Imports row delete");
    const synced = await addTxn(ws, runId, { origin: "sync", description: "Synced" });
    const adopted = await addTxn(ws, runId, {
      origin: "file",
      adopted_at: "2026-01-01 00:00:00",
      description: "Adopted",
    });
    const file = await addTxn(ws, runId, { origin: "file", description: "File" });
    const manual = await addTxn(ws, runId, { origin: "manual", description: "Manual" });
    await run(
      `INSERT INTO transaction_receipts (workspace_id, transaction_id, file_name, original_name, mime, size)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [ws, file, "r.pdf", "r.pdf", "application/pdf", 1],
    );

    expect(await imports.deleteImportedTransaction(ws, 999_999)).toBe("missing");
    expect(await imports.deleteImportedTransaction(ws, synced)).toBe("hidden");
    expect(
      await one<{ is_excluded: boolean }>("SELECT is_excluded FROM transactions WHERE id = $1", [
        synced,
      ]),
    ).toMatchObject({ is_excluded: true });
    expect(await imports.deleteImportedTransaction(ws, adopted)).toBe("hidden");
    expect(
      await one<{ is_excluded: boolean }>("SELECT is_excluded FROM transactions WHERE id = $1", [
        adopted,
      ]),
    ).toMatchObject({ is_excluded: false });
    expect(await imports.deleteImportedTransaction(ws, file)).toBe("deleted");
    expect(await one("SELECT 1 FROM transactions WHERE id = $1", [file])).toBeUndefined();
    expect(
      await one("SELECT 1 FROM transaction_receipts WHERE transaction_id = $1", [file]),
    ).toBeUndefined();
    expect(await imports.deleteImportedTransaction(ws, manual)).toBe("deleted");
  });

  it("finds group batches in chunk order", async () => {
    const { ws, runId } = await newWorkspace("Imports groups");
    const first = await imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: runId,
      origin: "upload",
      groupId: "group",
      chunkIndex: 1,
    });
    const second = await imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: null,
      origin: "upload",
      groupId: "group",
      chunkIndex: 0,
    });
    expect((await imports.findGroupBatch(ws, "group"))?.id).toBe(second);
    expect((await imports.listGroupBatches(ws, "group")).map((b) => b.id)).toEqual([second, first]);
    expect(await imports.findGroupBatch(ws, "missing")).toBeNull();
  });
});
