import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NormalizedRow } from "@/lib/import/types";

let getDb: typeof import("@/server/db/index").getDb;
let resolveAccount: typeof import("@/server/db/queries/accounts").resolveAccount;
let saveImport: typeof import("@/server/lib/import/save").saveImport;
let deleteImportBatch: typeof import("@/server/db/queries/imports").deleteImportBatch;
let getImportBatch: typeof import("@/server/db/queries/imports").getImportBatch;
let getBatchByClientToken: typeof import("@/server/db/queries/imports").getBatchByClientToken;
let createImportBatch: typeof import("@/server/db/queries/imports").createImportBatch;
let setWorkspaceBackendMode: typeof import("@/server/lib/backend-mode").setWorkspaceBackendMode;
let addReceipt: typeof import("@/server/db/queries/receipts").addReceipt;
let listReceipts: typeof import("@/server/db/queries/receipts").listReceipts;
let receiptFile: typeof import("@/server/db/queries/receipts").receiptFile;
let getAllCategories: typeof import("@/server/db/queries/categories").getAllCategories;
let computeDedupHash: typeof import("@/server/lib/dedup").computeDedupHash;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-save-branch-"));
  getDb = (await import("@/server/db/index")).getDb;
  ({ resolveAccount } = await import("@/server/db/queries/accounts"));
  ({ saveImport } = await import("@/server/lib/import/save"));
  ({ deleteImportBatch, getImportBatch, getBatchByClientToken, createImportBatch } =
    await import("@/server/db/queries/imports"));
  ({ setWorkspaceBackendMode } = await import("@/server/lib/backend-mode"));
  ({ addReceipt, listReceipts, receiptFile } = await import("@/server/db/queries/receipts"));
  ({ getAllCategories } = await import("@/server/db/queries/categories"));
  ({ computeDedupHash } = await import("@/server/lib/dedup"));
});

beforeEach(() => {
  getDb().prepare("DELETE FROM rules WHERE workspace_id = 1").run();
  getDb().prepare("DELETE FROM jobs WHERE workspace_id = 1").run();
  setWorkspaceBackendMode(1, "off");
});

let counter = 0;
function account(provider = "leumi") {
  counter += 1;
  return resolveAccount(1, {
    provider,
    kind: provider === "manual" || provider === "cash" ? "other" : "bank",
    number: `save-${counter}`,
    label: `Save ${counter}`,
    create: true,
  })!.account;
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

const errorOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error as { status?: number; code?: string };
  }
  throw new Error("expected the call to throw");
};

function insertStored(input: {
  accountId: number;
  accountNumber: string;
  date: string;
  description: string;
  amount: number;
  provider?: string;
  dedupHash?: string;
  dedupSequence?: number;
}) {
  const run = Number(
    getDb()
      .prepare(
        "INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at) VALUES (1, ?, 'completed', '1970-01-01', '2026-01-01')",
      )
      .run(input.provider ?? "leumi").lastInsertRowid,
  );
  getDb()
    .prepare(
      `INSERT INTO transactions
         (workspace_id, account_number, account_id, date, processed_date, original_amount,
          original_currency, charged_amount, description, type, status, provider, sync_run_id,
          dedup_hash, dedup_sequence, kind)
       VALUES (1, ?, ?, ?, ?, ?, 'ILS', ?, ?, 'normal', 'completed', ?, ?, ?, ?, 'expense')`,
    )
    .run(
      input.accountNumber,
      input.accountId,
      input.date,
      input.date,
      input.amount,
      input.amount,
      input.description,
      input.provider ?? "leumi",
      run,
      input.dedupHash ?? `stored-${input.accountId}-${input.date}-${input.description}`,
      input.dedupSequence ?? 0,
    );
}

function insertRule(value: string, kind: string | null, categoryId: number | null) {
  return Number(
    getDb()
      .prepare(
        "INSERT INTO rules (workspace_id, field, op, value, category_id, kind) VALUES (1, 'merchant', 'contains', ?, ?, ?)",
      )
      .run(value, categoryId, kind).lastInsertRowid,
  );
}

describe("saveImport guard branches", () => {
  it("requires an account", () => {
    const error = errorOf(() =>
      saveImport({ workspaceId: 1, accountId: 999_999, origin: "upload", rows: [] }),
    );
    expect(error.status).toBe(400);
    expect(error.code).toBe("accountMissing");
  });

  it("rejects a resume for a missing, undone or other-account batch", () => {
    const first = account();
    const second = account();
    const missing = errorOf(() =>
      saveImport({
        workspaceId: 1,
        accountId: first.id,
        origin: "upload",
        rows: [],
        resumeBatchId: 999_999,
      }),
    );
    expect(missing.status).toBe(404);

    const saved = saveImport({ workspaceId: 1, accountId: first.id, origin: "upload", rows: [] });
    const mismatch = errorOf(() =>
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

    deleteImportBatch(1, saved.batchId);
    const undone = errorOf(() =>
      saveImport({
        workspaceId: 1,
        accountId: first.id,
        origin: "upload",
        rows: [],
        resumeBatchId: saved.batchId,
      }),
    );
    expect(undone.status).toBe(409);
    expect(undone.code).toBe("importUndone");
  });

  it("rejects a client token whose batch was undone", () => {
    const acc = account();
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [],
      clientToken: "save-undone-token",
    });
    deleteImportBatch(1, saved.batchId);
    const error = errorOf(() =>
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

  it("replays a completed client token and resumes a null-account batch", () => {
    const acc = account();
    const first = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id)],
      clientToken: "save-replay-complete",
    });
    const replay = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [],
      clientToken: "save-replay-complete",
    });
    expect(replay.batchId).toBe(first.batchId);
    expect(replay.added).toBe(first.added);

    const legacyBatch = createImportBatch({
      workspaceId: 1,
      accountId: null,
      syncRunId: null,
      origin: "upload",
      postCommitStatus: "completed",
    });
    const resumed = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [],
      resumeBatchId: legacyBatch,
    });
    expect(resumed.batchId).toBe(legacyBatch);
  });

  it("resumes a tokenless retry when the post-commit pass is unfinished", () => {
    const acc = account();
    const first = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id)],
      fileSha256: "save-unfinished-sha",
    });
    getDb()
      .prepare("UPDATE import_batches SET post_commit_status = 'failed' WHERE id = ?")
      .run(first.batchId);
    const retry = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id)],
      fileSha256: "save-unfinished-sha",
    });
    expect(retry.batchId).toBe(first.batchId);
    expect(getImportBatch(1, first.batchId)?.postCommitStatus).toBe("completed");
  });

  it("rejects an already-imported completed file unless forced or allowed", () => {
    const acc = account();
    const first = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id)],
      fileSha256: "save-completed-sha",
    });
    expect(first.added).toBe(1);

    const error = errorOf(() =>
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

    const allowed = saveImport({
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
  it("applies a rule kind unless the user set the kind", () => {
    const acc = account();
    insertRule("Rule save merchant", "income", null);
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, { rowIndex: 1, description: "Rule save merchant", kindSource: "sign" }),
        row(acc.id, {
          rowIndex: 2,
          description: "Rule save merchant user",
          kindSource: "user",
        }),
      ],
    });
    expect(saved.added).toBe(2);
    const rows = getDb()
      .prepare(
        "SELECT description, kind, charged_amount AS amount, kind_source AS kindSource FROM transactions WHERE import_batch_id = ? ORDER BY import_row_index",
      )
      .all(saved.batchId) as {
      description: string;
      kind: string;
      amount: number;
      kindSource: string;
    }[];
    expect(rows[0]).toMatchObject({ kind: "income", amount: 100, kindSource: "rule" });
    expect(rows[1]).toMatchObject({ kind: "expense", amount: -100, kindSource: "user" });
  });

  it("treats a manual account as cash and stores user memo source", () => {
    const manual = account("manual");
    const saved = saveImport({
      workspaceId: 1,
      accountId: manual.id,
      origin: "upload",
      rows: [row(manual.id, { description: "Manual shop" })],
    });
    expect(saved.added).toBe(1);
    expect(
      getDb()
        .prepare(
          "SELECT provider, origin, memo_source AS memoSource FROM transactions WHERE import_batch_id = ?",
        )
        .get(saved.batchId),
    ).toEqual({ provider: "cash", origin: "manual", memoSource: "user" });
  });

  it("uses file or user memo source for a regular account", () => {
    const acc = account();
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, { rowIndex: 1, description: "No memo shop" }),
        row(acc.id, { rowIndex: 2, description: "Memo shop", memo: "note" }),
      ],
    });
    const rows = getDb()
      .prepare(
        "SELECT description, memo_source AS memoSource FROM transactions WHERE import_batch_id = ? ORDER BY import_row_index",
      )
      .all(saved.batchId);
    expect(rows).toEqual([
      { description: "No memo shop", memoSource: "file" },
      { description: "Memo shop", memoSource: "user" },
    ]);
  });

  it("stores fallbacks for a missing original amount, currency and processed date", () => {
    const acc = account();
    const saved = saveImport({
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
    expect(
      getDb()
        .prepare(
          "SELECT original_amount AS amount, original_currency AS currency, processed_date AS processedDate, charged_currency AS chargedCurrency FROM transactions WHERE import_batch_id = ?",
        )
        .get(saved.batchId),
    ).toEqual({
      amount: -100,
      currency: "ILS",
      processedDate: "2024-05-05",
      chargedCurrency: "ILS",
    });
  });

  it("marks installment rows and normal rows", () => {
    const acc = account();
    const saved = saveImport({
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
    const types = getDb()
      .prepare("SELECT type FROM transactions WHERE import_batch_id = ? ORDER BY import_row_index")
      .all(saved.batchId) as { type: string }[];
    expect(types.map((entry) => entry.type)).toEqual(["installments", "normal"]);
  });

  it("saves a transfer and a user category", () => {
    const acc = account();
    const category = getAllCategories(1, "expense")[0];
    const saved = saveImport({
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
    const rows = getDb()
      .prepare(
        "SELECT kind, category_id AS categoryId, category_source AS categorySource, category_origin AS categoryOrigin FROM transactions WHERE import_batch_id = ? ORDER BY import_row_index",
      )
      .all(saved.batchId);
    expect(rows[0]).toMatchObject({
      kind: "transfer",
      categoryId: null,
      categorySource: null,
      categoryOrigin: "none",
    });
    expect(rows[1]).toMatchObject({
      kind: "expense",
      categoryId: category.id,
      categorySource: "user",
      categoryOrigin: "user",
    });
  });

  it("handles an unknown category id as a non-fatal warning", () => {
    const acc = account();
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Unknown category row", categoryId: 999_999 })],
    });
    expect(saved.added).toBe(1);
    expect(saved.errors).toBe(0);
    expect(
      getDb()
        .prepare("SELECT category_id AS categoryId FROM transactions WHERE import_batch_id = ?")
        .get(saved.batchId),
    ).toEqual({ categoryId: null });
  });

  it("stores a balance with and without a previous snapshot", () => {
    const noPrevious = account();
    const first = saveImport({
      workspaceId: 1,
      accountId: noPrevious.id,
      origin: "upload",
      rows: [row(noPrevious.id, { description: "Balance row" })],
      balance: { value: 500, asOf: "2024-06-01" },
    });
    expect(getImportBatch(1, first.batchId)).toMatchObject({
      balanceValue: null,
      balanceAsOf: JSON.stringify({
        hadPrevious: false,
        asOf: null,
        source: null,
        wroteAsOf: "2024-06-01",
        wroteSource: "file",
      }),
    });

    const withPrevious = account();
    getDb()
      .prepare(
        `INSERT INTO account_balances
           (workspace_id, provider, account_number, account_id, balance, source, as_of)
         VALUES (1, ?, ?, ?, 800, 'manual', '2024-01-01')`,
      )
      .run(withPrevious.provider, withPrevious.number, withPrevious.id);
    const second = saveImport({
      workspaceId: 1,
      accountId: withPrevious.id,
      origin: "upload",
      rows: [row(withPrevious.id, { description: "Balance row two" })],
      balance: { value: 700, asOf: "2024-06-02" },
    });
    const batch = getImportBatch(1, second.batchId);
    expect(batch?.balanceValue).toBe(800);
    expect(JSON.parse(batch!.balanceAsOf!)).toEqual({
      hadPrevious: true,
      asOf: "2024-01-01",
      source: "manual",
      wroteAsOf: "2024-06-02",
      wroteSource: "file",
    });
    expect(
      getDb()
        .prepare("SELECT balance FROM account_balances WHERE account_id = ?")
        .get(withPrevious.id),
    ).toEqual({ balance: 700 });
  });

  it("records a fatal row without inserting a transaction", () => {
    const acc = account();
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "" })],
    });
    expect(saved).toMatchObject({ added: 0, errors: 1 });
    expect(
      getDb()
        .prepare("SELECT status, reason_code AS code FROM import_batch_rows WHERE batch_id = ?")
        .get(saved.batchId),
    ).toEqual({ status: "error", code: "descriptionMissing" });
  });

  it("keeps a dictionary category but leaves the legacy category source empty", () => {
    const acc = account();
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, {
          description: "\u05e9\u05d5\u05e4\u05e8\u05e1\u05dc",
        }),
      ],
    });
    const stored = getDb()
      .prepare(
        "SELECT category_id AS categoryId, category_source AS source, category_origin AS origin FROM transactions WHERE import_batch_id = ?",
      )
      .get(saved.batchId) as { categoryId: number | null; source: string | null; origin: string };
    expect(stored.categoryId).not.toBeNull();
    expect(stored.source).toBeNull();
    expect(stored.origin).toBe("dictionary");
  });

  it("accepts an empty row list and still records the batch", () => {
    const acc = account();
    const saved = saveImport({ workspaceId: 1, accountId: acc.id, origin: "upload", rows: [] });
    expect(saved).toMatchObject({ added: 0, duplicates: 0, skipped: 0, errors: 0 });
    expect(getImportBatch(1, saved.batchId)?.status).toBe("saved");
  });
});

describe("saveImport dedupe and insertion branches", () => {
  it("skips a possible duplicate unless the user asks to include it", () => {
    const acc = account();
    insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-04",
      description: "Coffee Shop TLV",
      amount: -100,
    });
    const skipped = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Coffee Shop TLV Center" })],
    });
    expect(skipped).toMatchObject({ added: 0, skipped: 1 });

    const included = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Coffee Shop TLV Center" })],
      includePossible: true,
    });
    expect(included.added).toBe(1);
    const batchRow = getDb()
      .prepare(
        "SELECT status, reason_code AS reasonCode FROM import_batch_rows WHERE batch_id = ? ORDER BY id DESC LIMIT 1",
      )
      .get(included.batchId);
    expect(batchRow).toEqual({ status: "added", reasonCode: "possibleDuplicate" });
  });

  it("reports a stored identical row as a duplicate", () => {
    const acc = account();
    insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-05",
      description: "Same stored row",
      amount: -100,
    });
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Same stored row" })],
    });
    expect(saved).toMatchObject({ added: 0, duplicates: 1 });
  });

  it("counts an insert conflict as a duplicate", () => {
    const acc = account();
    const dedupHash = computeDedupHash({
      accountNumber: acc.number,
      date: "2024-08-08",
      originalAmount: -100,
      originalCurrency: "ILS",
      description: "Conflict row",
      accountIdentity: `${acc.id}:${acc.provider}`,
    });
    insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2020-01-01",
      description: "Conflict row",
      amount: -100,
      dedupHash,
      dedupSequence: 0,
    });
    const saved = saveImport({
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

  it("uses the highest stored sequence for identical hashes", () => {
    const acc = account();
    insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-05",
      description: "Sequence one",
      amount: -100,
      dedupHash: "shared-sequence-hash",
      dedupSequence: 10,
    });
    insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-05",
      description: "Sequence two",
      amount: -100,
      dedupHash: "shared-sequence-hash",
      dedupSequence: 1,
    });
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "New sequence row" })],
    });
    expect(saved.added).toBe(1);
  });
});

describe("saveImport backend post-commit branches", () => {
  it("enqueues a normal job when the backend is on", () => {
    const acc = account();
    setWorkspaceBackendMode(1, "on");
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Backend on row" })],
    });
    expect(saved.added).toBe(1);
    expect(
      getDb()
        .prepare(
          "SELECT type, shadow FROM jobs WHERE workspace_id = 1 AND type = 'import.finalize'",
        )
        .all(),
    ).toEqual([{ type: "import.finalize", shadow: 0 }]);
  });

  it("does not enqueue for an empty batch even when the backend is on", () => {
    const acc = account();
    setWorkspaceBackendMode(1, "on");
    saveImport({ workspaceId: 1, accountId: acc.id, origin: "upload", rows: [] });
    const jobs = getDb()
      .prepare("SELECT COUNT(*) AS n FROM jobs WHERE workspace_id = 1 AND type = 'import.finalize'")
      .get() as { n: number };
    expect(jobs.n).toBe(0);
  });

  it("enqueues a shadow job and skips it when there are no added rows", () => {
    const acc = account();
    setWorkspaceBackendMode(1, "shadow");
    saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Backend shadow row" })],
    });
    expect(
      getDb()
        .prepare("SELECT shadow FROM jobs WHERE workspace_id = 1 AND type = 'import.finalize'")
        .all(),
    ).toEqual([{ shadow: 1 }]);

    saveImport({ workspaceId: 1, accountId: acc.id, origin: "upload", rows: [] });
    const jobs = getDb()
      .prepare("SELECT COUNT(*) AS n FROM jobs WHERE workspace_id = 1 AND type = 'import.finalize'")
      .get() as { n: number };
    expect(jobs.n).toBe(1);
  });

  it("reports post-commit failure and persists the failed status", () => {
    const acc = account();
    setWorkspaceBackendMode(1, "on");
    getDb().exec(
      `CREATE TRIGGER IF NOT EXISTS fail_import_finalize_job BEFORE INSERT ON jobs
       WHEN NEW.type = 'import.finalize'
       BEGIN SELECT RAISE(ABORT, 'job insert failed'); END;`,
    );
    try {
      const error = errorOf(() =>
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
      getDb().exec("DROP TRIGGER IF EXISTS fail_import_finalize_job");
    }
    const batch = getBatchByClientToken(1, "save-postcommit-failure");
    expect(batch?.postCommitStatus).toBe("failed");
    expect(batch?.postCommitError).toContain("job insert failed");
  });
});

describe("saveImport receipt cleanup", () => {
  it("deletes a receipt record and file when the import is undone", () => {
    const acc = account();
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Receipt row" })],
    });
    const txn = getDb()
      .prepare("SELECT id FROM transactions WHERE import_batch_id = ?")
      .get(saved.batchId) as { id: number };
    const receipt = addReceipt(1, txn.id, {
      name: "receipt.pdf",
      mime: "application/pdf",
      data: Buffer.from("receipt bytes"),
    });
    expect(receipt).not.toBeNull();
    expect(listReceipts(1, txn.id)).toHaveLength(1);
    expect(receiptFile(1, receipt!)).not.toBeNull();

    deleteImportBatch(1, saved.batchId);
    expect(listReceipts(1, txn.id)).toEqual([]);
    expect(receiptFile(1, receipt!)).toBeNull();
  });
});
