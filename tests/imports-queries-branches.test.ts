import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: the import history / undo surface. Every delete path shares cleanDependencies, and a batch is
// the undo unit, so the tests cover adopted rows, group undo, balance restore and merchant forgetting.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-imports-branches-"));

let imports: typeof import("@/server/db/queries/imports");
let workspaces: typeof import("@/server/db/queries/workspaces");
let getDb: typeof import("@/server/db").getDb;

let seq = 0;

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

function addTxn(ws: number, runId: number, overrides: Partial<TxnFixture> = {}): number {
  const row = { ...txnDefaults(), ...overrides, dedup_hash: `h${++seq}` };
  const columns = Object.keys(row) as (keyof TxnFixture)[];
  const result = getDb()
    .prepare(
      `INSERT INTO transactions (workspace_id, sync_run_id, ${columns.join(", ")})
       VALUES (?, ?, ${columns.map(() => "?").join(", ")})`,
    )
    .run(ws, runId, ...columns.map((column) => row[column]));
  return Number(result.lastInsertRowid);
}

function addAccount(
  ws: number,
  provider: string,
  kind: "bank" | "card" | "other",
  number: string,
  label: string,
  currency = "ILS",
): number {
  return Number(
    getDb()
      .prepare(
        "INSERT INTO accounts (workspace_id, provider, kind, number, label, currency) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(ws, provider, kind, number, label, currency).lastInsertRowid,
  );
}

function category(ws: number): number {
  return (
    getDb()
      .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
      .get(ws) as { id: number }
  ).id;
}

function newWorkspace(name: string): { ws: number; runId: number } {
  const ws = workspaces.createWorkspace(name).id;
  const runId = imports.createLegacySyncRun(ws, "statement.csv");
  return { ws, runId };
}

beforeAll(async () => {
  getDb = (await import("@/server/db")).getDb;
  getDb();
  imports = await import("@/server/db/queries/imports");
  workspaces = await import("@/server/db/queries/workspaces");
});

describe("import batch history", () => {
  it("creates batches with defaults, reads every key and resolves every reference form", () => {
    const { ws, runId } = newWorkspace("Imports history");
    const batch = imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: runId,
      origin: "upload",
      fileName: "a.csv",
      fileSha256: "sha-a",
      groupId: "g",
      chunkIndex: 0,
    });
    const otherRun = imports.createLegacySyncRun(ws, null, "card");
    const syncBatch = imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: otherRun,
      origin: "paste",
    });
    const sheetBatch = imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: null,
      origin: "sheet",
    });
    getDb()
      .prepare("UPDATE import_batches SET legacy_sheet_import_id = 77 WHERE id = ?")
      .run(sheetBatch);

    expect(imports.getImportBatch(ws, batch)).toMatchObject({
      status: "saved",
      postCommitStatus: "completed",
      chunkIndex: 0,
      groupId: "g",
    });
    expect(imports.getImportBatch(ws, 999_999)).toBeNull();
    expect(imports.getBatchByClientToken(ws, "missing")).toBeNull();
    expect(imports.findBatchBySyncRun(ws, 999_999)).toBeNull();
    expect(imports.resolveBatchId(ws, batch)).toBe(batch);
    expect(imports.resolveBatchId(ws, String(batch))).toBe(batch);
    expect(imports.resolveBatchId(ws, `batch-${batch}`)).toBe(batch);
    expect(imports.resolveBatchId(ws, `sync-${otherRun}`)).toBe(syncBatch);
    expect(imports.resolveBatchId(ws, "sheet-77")).toBe(sheetBatch);
    expect(imports.resolveBatchId(ws, 0)).toBeNull();
    expect(imports.resolveBatchId(ws, 1.5)).toBeNull();
    expect(imports.resolveBatchId(ws, "nope")).toBeNull();
    expect(imports.resolveBatchId(ws, "0")).toBeNull();
    expect(imports.resolveBatchId(ws, "sync-999999")).toBeNull();
    expect(imports.resolveBatchId(ws, "sheet-999999")).toBeNull();
    expect(imports.resolveBatchId(ws, 999_999)).toBeNull();
  });

  it("finalizes counts, derives failed status, tracks post-commit state and lists account labels", () => {
    const { ws, runId } = newWorkspace("Imports counts");
    const accountId = addAccount(ws, "hapoalim", "bank", "1234", "Checking");
    const batch = imports.createImportBatch({
      workspaceId: ws,
      accountId,
      syncRunId: runId,
      origin: "upload",
      groupId: "group-a",
      chunkIndex: 0,
    });
    imports.createImportBatch({
      workspaceId: ws,
      accountId,
      syncRunId: null,
      origin: "upload",
      groupId: "group-a",
      chunkIndex: 1,
    });

    imports.finalizeBatch(ws, batch, { added: 0, duplicates: 0, skipped: 2, errors: 1 });
    expect(imports.getImportBatch(ws, batch)?.status).toBe("failed");
    imports.finalizeBatch(ws, batch, { added: 1, duplicates: 0, skipped: 0, errors: 0 });
    expect(imports.getImportBatch(ws, batch)?.status).toBe("saved");
    imports.finalizeBatch(ws, batch, { added: 0, duplicates: 0, skipped: 0, errors: 0 }, "partial");
    expect(imports.getImportBatch(ws, batch)?.status).toBe("partial");

    imports.setBatchPostCommitStatus(ws, batch, "running");
    expect(imports.getImportBatch(ws, batch)?.postCommitStatus).toBe("running");
    imports.setBatchPostCommitStatus(ws, batch, "failed", "boom");
    expect(imports.getImportBatch(ws, batch)).toMatchObject({
      postCommitStatus: "failed",
      postCommitError: "boom",
    });

    imports.insertBatchRow({ batchId: batch, transactionId: null, rowIndex: 0, status: "added" });
    expect(imports.listImportBatchRows(ws, batch)).toHaveLength(1);
    const listed = imports.listImportBatches(ws, 10);
    expect(listed.find((b) => b.id === batch)).toMatchObject({
      accountLabel: "Checking",
      groupCount: 2,
    });
  });

  it("finds batches by sha with and without an account, ignoring undone batches", () => {
    const { ws, runId } = newWorkspace("Imports sha");
    const first = addAccount(ws, "hapoalim", "bank", "1111", "A");
    const second = addAccount(ws, "max", "card", "2222", "B");
    const older = imports.createImportBatch({
      workspaceId: ws,
      accountId: first,
      syncRunId: runId,
      origin: "upload",
      fileSha256: "same",
    });
    const newer = imports.createImportBatch({
      workspaceId: ws,
      accountId: second,
      syncRunId: null,
      origin: "upload",
      fileSha256: "same",
    });
    getDb().prepare("UPDATE import_batches SET status = 'undone' WHERE id = ?").run(newer);

    expect(imports.findBatchBySha(ws, "same")?.id).toBe(older);
    expect(imports.findBatchBySha(ws, "same", null)?.id).toBe(older);
    expect(imports.findBatchBySha(ws, "same", first)?.id).toBe(older);
    expect(imports.findBatchBySha(ws, "same", second)).toBeNull();
    expect(imports.findBatchBySha(ws, "missing")).toBeNull();
  });

  it("relearns merchant memory for a batch, with and without hit increments", () => {
    const { ws, runId } = newWorkspace("Imports memory");
    const cat = category(ws);
    const batch = imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: runId,
      origin: "upload",
    });
    addTxn(ws, runId, {
      import_batch_id: batch,
      description: "Supermarket Alpha",
      category_id: cat,
      category_origin: "memory",
      kind: "expense",
    });
    addTxn(ws, runId, {
      import_batch_id: batch,
      description: "Employer",
      category_id: cat,
      category_origin: "user",
      kind: "income",
    });
    addTxn(ws, runId, {
      import_batch_id: batch,
      description: "",
      category_id: cat,
      category_origin: "memory",
      kind: "expense",
    });

    expect(imports.learnMerchantMemoryForBatch(ws, batch)).toBe(3);
    expect(imports.learnMerchantMemoryForBatch(ws, batch, { incrementHits: false })).toBe(3);
    expect(imports.learnMerchantMemoryForBatch(ws, 999_999)).toBe(0);
  });

  it("stores pending files and import profiles", () => {
    const { ws } = newWorkspace("Imports pending");
    const base = {
      workspaceId: ws,
      path: path.join(os.tmpdir(), "pending.csv"),
      fileName: "pending.csv",
      fileSha256: null,
      size: 10,
      mtimeMs: 1,
      detectedFormat: "csv",
      reasonCode: null,
    };
    const id = imports.upsertPendingFile(base);
    expect(imports.getPendingFile(ws, id)).toMatchObject({ status: "pending", size: 10 });
    expect(imports.getPendingFile(ws, 999_999)).toBeNull();

    expect(
      imports.upsertPendingFile({ ...base, size: 20, fileName: "renamed.csv", status: "failed" }),
    ).toBe(id);
    expect(imports.getPendingFile(ws, id)).toMatchObject({ size: 20, fileName: "renamed.csv" });
    expect(imports.listPendingFiles(ws).some((f) => f.id === id)).toBe(true);

    imports.setPendingStatus(ws, id, "ignored");
    expect(imports.listPendingFiles(ws, "ignored").some((f) => f.id === id)).toBe(true);
    expect(imports.listPendingFiles(ws, "all").some((f) => f.id === id)).toBe(true);

    expect(imports.getImportProfileRow(ws, "missing")).toBeNull();
    imports.putImportProfileRow(ws, "key", '{"a":1}');
    imports.putImportProfileRow(ws, "key", '{"a":2}');
    expect(imports.getImportProfileRow(ws, "key")).toBe('{"a":2}');
    expect(imports.listImportProfileRows(ws)).toContainEqual({ key: "key", json: '{"a":2}' });
  });

  it("finds stored duplicate candidates through direct and legacy account identity", () => {
    const { ws, runId } = newWorkspace("Imports candidates");
    const account = addAccount(ws, "hapoalim", "bank", "1234", "Main");
    const direct = addTxn(ws, runId, {
      account_id: account,
      account_number: "1234",
      provider: "hapoalim",
      date: "2026-02-10",
      charged_amount: -40,
    });
    addTxn(ws, runId, {
      account_id: null,
      account_number: "1234",
      provider: "hapoalim",
      date: "2026-02-11",
      charged_amount: -50,
    });
    const rows = imports.storedImportCandidates(ws, account, "1234", "2026-02-10", "2026-02-12");
    expect(rows.map((r) => r.id)).toContain(direct);
    expect(rows).toHaveLength(2);

    addAccount(ws, "hapoalim", "bank", "1234", "Duplicate id", "USD");
    const unique = imports.storedImportCandidates(ws, account, "1234", "2026-02-10", "2026-02-12");
    expect(unique.map((r) => r.id)).toEqual([direct]);
  });
});

describe("import undo branches", () => {
  it("undoes a whole group, keeps adopted rows, cleans dependencies and restores balances", () => {
    const { ws, runId } = newWorkspace("Imports undo group");
    const db = getDb();
    const firstAccount = addAccount(ws, "hapoalim", "bank", "1111", "A");
    const secondAccount = addAccount(ws, "max", "card", "2222", "B");
    const cat = category(ws);
    const batchOne = imports.createImportBatch({
      workspaceId: ws,
      accountId: firstAccount,
      syncRunId: runId,
      origin: "upload",
      groupId: "g",
      chunkIndex: 0,
      balanceAsOf: JSON.stringify({ asOf: "2025-12-01", source: "file" }),
      balanceValue: 123,
    });
    const batchTwo = imports.createImportBatch({
      workspaceId: ws,
      accountId: secondAccount,
      syncRunId: null,
      origin: "upload",
      groupId: "g",
      chunkIndex: 1,
      balanceAsOf: "",
      balanceValue: null,
    });
    db.prepare(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(ws, "hapoalim", "1111", 999, firstAccount, "sync");
    db.prepare(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(ws, "max", "2222", 50, secondAccount, "file");

    const synced = addTxn(ws, runId, {
      origin: "sync",
      import_batch_id: batchOne,
      merchant_key: "k1",
      description: "Synced row",
    });
    const adopted = addTxn(ws, runId, {
      origin: "file",
      adopted_at: "2026-01-01 00:00:00",
      import_batch_id: batchTwo,
      merchant_key: "k1",
      description: "Adopted row",
    });
    const deletedFile = addTxn(ws, runId, {
      origin: "file",
      import_batch_id: batchOne,
      merchant_key: "k2",
      description: "Delete me",
      category_id: cat,
      category_origin: "memory",
    });
    const deletedManual = addTxn(ws, runId, {
      origin: "manual",
      import_batch_id: batchTwo,
      merchant_key: "k3",
      description: "Manual row",
    });
    addTxn(ws, runId, {
      origin: "sync",
      merchant_key: "k1",
      description: "Outside row",
    });
    addTxn(ws, runId, {
      origin: "sync",
      merchant_key: "k2",
      description: "Outside row with the deleted merchant",
    });

    for (const key of ["k1", "k2", "k3"]) {
      db.prepare(
        `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
         VALUES (?, ?, ?, 'expense', 'user')`,
      ).run(ws, key, cat);
    }
    db.prepare(
      `INSERT INTO transaction_receipts (workspace_id, transaction_id, file_name, original_name, mime, size)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(ws, deletedFile, "receipt.pdf", "receipt.pdf", "application/pdf", 10);
    db.prepare(
      `INSERT INTO transaction_receipts (workspace_id, transaction_id, file_name, original_name, mime, size)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(ws, deletedFile, "../escape.pdf", "escape.pdf", "application/pdf", 10);
    db.prepare(
      `INSERT INTO expense_shares (workspace_id, transaction_id, person, amount)
       VALUES (?, ?, ?, ?)`,
    ).run(ws, deletedFile, "u1", 10);
    db.prepare(
      `INSERT INTO expense_shares (workspace_id, transaction_id, person, amount)
       VALUES (?, ?, ?, ?)`,
    ).run(ws, deletedManual, "u2", 20);

    const result = imports.deleteImportBatch(ws, batchOne, { group: true });

    expect(result).toMatchObject({ removed: 2, keptAdopted: 2, groupId: "g" });
    expect(result.batches).toHaveLength(2);
    expect(result.batches).toEqual(expect.arrayContaining([batchOne, batchTwo]));
    expect(imports.getImportBatch(ws, batchOne)?.status).toBe("undone");
    expect(imports.getImportBatch(ws, batchTwo)?.status).toBe("undone");
    const kept = db
      .prepare("SELECT import_batch_id FROM transactions WHERE id = ?")
      .get(synced) as {
      import_batch_id: number | null;
    };
    const keptAdopted = db
      .prepare("SELECT import_batch_id FROM transactions WHERE id = ?")
      .get(adopted) as { import_batch_id: number | null };
    expect(kept.import_batch_id).toBeNull();
    expect(keptAdopted.import_batch_id).toBeNull();
    expect(db.prepare("SELECT 1 FROM transactions WHERE id = ?").get(deletedFile)).toBeUndefined();
    expect(
      db.prepare("SELECT 1 FROM transactions WHERE id = ?").get(deletedManual),
    ).toBeUndefined();

    const restored = db
      .prepare("SELECT balance, source, as_of FROM account_balances WHERE account_id = ?")
      .get(firstAccount) as { balance: number; source: string; as_of: string };
    expect(restored).toEqual({ balance: 123, source: "file", as_of: "2025-12-01" });
    expect(
      db.prepare("SELECT 1 FROM account_balances WHERE account_id = ?").get(secondAccount),
    ).toBeUndefined();

    const keys = (
      db.prepare("SELECT merchant_key FROM merchant_categories WHERE workspace_id = ?").all(ws) as {
        merchant_key: string;
      }[]
    ).map((r) => r.merchant_key);
    expect(keys.sort()).toEqual(["k1", "k2"]);
    expect(
      db.prepare("SELECT 1 FROM transaction_receipts WHERE transaction_id = ?").get(deletedFile),
    ).toBeUndefined();
    expect(
      db.prepare("SELECT 1 FROM expense_shares WHERE transaction_id = ?").get(deletedFile),
    ).toBeUndefined();
    expect(
      db.prepare("SELECT 1 FROM expense_shares WHERE transaction_id = ?").get(deletedManual),
    ).toBeUndefined();
  });

  it("inserts a restored balance when the account had none, and reads legacy plain dates", () => {
    const { ws, runId } = newWorkspace("Imports undo balance");
    const db = getDb();
    const missingAccount = addAccount(ws, "hapoalim", "bank", "3333", "C");
    const legacyAccount = addAccount(ws, "hapoalim", "bank", "4444", "D");
    const emptyMetaAccount = addAccount(ws, "hapoalim", "bank", "5555", "E");
    const insertBatch = imports.createImportBatch({
      workspaceId: ws,
      accountId: missingAccount,
      syncRunId: runId,
      origin: "upload",
      balanceAsOf: JSON.stringify({ source: "calculated" }),
      balanceValue: 321,
    });
    const legacyBatch = imports.createImportBatch({
      workspaceId: ws,
      accountId: legacyAccount,
      syncRunId: null,
      origin: "upload",
      balanceAsOf: "2024-05-01",
      balanceValue: 77,
    });
    const emptyMetaBatch = imports.createImportBatch({
      workspaceId: ws,
      accountId: emptyMetaAccount,
      syncRunId: null,
      origin: "upload",
      balanceAsOf: "{}",
      balanceValue: null,
    });
    db.prepare(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source)
       VALUES (?, ?, ?, ?, ?, 'sync')`,
    ).run(ws, "hapoalim", "4444", 7, legacyAccount);
    db.prepare(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source)
       VALUES (?, ?, ?, ?, ?, 'sync')`,
    ).run(ws, "hapoalim", "5555", 9, emptyMetaAccount);

    imports.deleteImportBatch(ws, insertBatch);
    imports.deleteImportBatch(ws, legacyBatch);
    imports.deleteImportBatch(ws, emptyMetaBatch);

    const inserted = db
      .prepare("SELECT balance, source, as_of FROM account_balances WHERE account_id = ?")
      .get(missingAccount) as { balance: number; source: string; as_of: string | null };
    expect(inserted).toEqual({ balance: 321, source: "calculated", as_of: null });
    const legacy = db
      .prepare("SELECT balance, source, as_of FROM account_balances WHERE account_id = ?")
      .get(legacyAccount) as { balance: number; source: string; as_of: string };
    expect(legacy).toEqual({ balance: 77, source: "file", as_of: "2024-05-01" });
    const emptyMeta = db
      .prepare("SELECT balance, source, as_of FROM account_balances WHERE account_id = ?")
      .get(emptyMetaAccount) as { balance: number; source: string; as_of: string | null };
    expect(emptyMeta).toEqual({ balance: 0, source: "file", as_of: null });
  });

  it("skips restoring already-undone batches and returns early without a balance snapshot", () => {
    const { ws, runId } = newWorkspace("Imports undo skip");
    const db = getDb();
    const account = addAccount(ws, "hapoalim", "bank", "5555", "E");
    const undone = imports.createImportBatch({
      workspaceId: ws,
      accountId: account,
      syncRunId: runId,
      origin: "upload",
      balanceAsOf: JSON.stringify({ source: "file" }),
      balanceValue: 999,
    });
    const noAccount = imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: null,
      origin: "upload",
      balanceAsOf: JSON.stringify({ source: "file" }),
      balanceValue: 999,
    });
    const noSnapshot = imports.createImportBatch({
      workspaceId: ws,
      accountId: account,
      syncRunId: null,
      origin: "upload",
    });
    db.prepare(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source)
       VALUES (?, ?, ?, ?, ?, 'sync')`,
    ).run(ws, "hapoalim", "5555", 5, account);
    db.prepare("UPDATE import_batches SET status = 'undone' WHERE id = ?").run(undone);

    imports.deleteImportBatch(ws, undone);
    imports.deleteImportBatch(ws, noAccount);
    imports.deleteImportBatch(ws, noSnapshot);

    const row = db
      .prepare("SELECT balance, source FROM account_balances WHERE account_id = ?")
      .get(account) as { balance: number; source: string };
    expect(row).toEqual({ balance: 5, source: "sync" });
    expect(imports.getImportBatch(ws, noAccount)?.status).toBe("undone");
    expect(imports.getImportBatch(ws, noSnapshot)?.status).toBe("undone");
  });

  it("handles missing batches, adopted-only batches and exported dependency cleanups", () => {
    const { ws, runId } = newWorkspace("Imports undo empty");
    expect(imports.deleteImportBatch(ws, 999_999)).toEqual({
      removed: 0,
      keptAdopted: 0,
      batches: [],
      groupId: null,
    });
    const batch = imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: runId,
      origin: "upload",
    });
    addTxn(ws, runId, {
      origin: "sync",
      import_batch_id: batch,
      description: "Adopted elsewhere",
    });
    expect(imports.deleteImportBatch(ws, batch)).toMatchObject({ removed: 0, keptAdopted: 1 });
    imports.cleanDependencies(ws, []);
  });

  it("deletes, hides or reports missing per-row transactions", () => {
    const { ws, runId } = newWorkspace("Imports row delete");
    const synced = addTxn(ws, runId, { origin: "sync", description: "Synced" });
    const adopted = addTxn(ws, runId, {
      origin: "file",
      adopted_at: "2026-01-01 00:00:00",
      description: "Adopted",
    });
    const file = addTxn(ws, runId, { origin: "file", description: "File" });
    const manual = addTxn(ws, runId, { origin: "manual", description: "Manual" });
    getDb()
      .prepare(
        `INSERT INTO transaction_receipts (workspace_id, transaction_id, file_name, original_name, mime, size)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(ws, file, "r.pdf", "r.pdf", "application/pdf", 1);

    expect(imports.deleteImportedTransaction(ws, 999_999)).toBe("missing");
    expect(imports.deleteImportedTransaction(ws, synced)).toBe("hidden");
    expect(
      (
        getDb().prepare("SELECT is_excluded FROM transactions WHERE id = ?").get(synced) as {
          is_excluded: number;
        }
      ).is_excluded,
    ).toBe(1);
    expect(imports.deleteImportedTransaction(ws, adopted)).toBe("hidden");
    expect(
      getDb().prepare("SELECT is_excluded FROM transactions WHERE id = ?").get(adopted),
    ).toMatchObject({ is_excluded: 0 });
    expect(imports.deleteImportedTransaction(ws, file)).toBe("deleted");
    expect(getDb().prepare("SELECT 1 FROM transactions WHERE id = ?").get(file)).toBeUndefined();
    expect(
      getDb().prepare("SELECT 1 FROM transaction_receipts WHERE transaction_id = ?").get(file),
    ).toBeUndefined();
    expect(imports.deleteImportedTransaction(ws, manual)).toBe("deleted");
  });

  it("finds group batches in chunk order", () => {
    const { ws, runId } = newWorkspace("Imports groups");
    const first = imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: runId,
      origin: "upload",
      groupId: "group",
      chunkIndex: 1,
    });
    const second = imports.createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: null,
      origin: "upload",
      groupId: "group",
      chunkIndex: 0,
    });
    expect(imports.findGroupBatch(ws, "group")?.id).toBe(second);
    expect(imports.listGroupBatches(ws, "group").map((b) => b.id)).toEqual([second, first]);
    expect(imports.findGroupBatch(ws, "missing")).toBeNull();
  });
});
