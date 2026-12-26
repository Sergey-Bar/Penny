import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { normalizeMerchant } from "@/lib/merchant-normalize";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";
import type { SqlValue } from "@penny/db";

let pg: TestDatabase;
let previewImport: typeof import("@/server/lib/import/preview").previewImport;
let saveImport: typeof import("@/server/lib/import/save").saveImport;
let deleteImportBatch: typeof import("@/server/db/queries/imports").deleteImportBatch;
let getImportBatch: typeof import("@/server/db/queries/imports").getImportBatch;
let upsertImportAccountBalance: typeof import("@penny/db").upsertImportAccountBalance;
let normalizeImportRow: typeof import("@/lib/import/normalize").normalizeImportRow;

beforeAll(async () => {
  pg = await createTestDatabase("penny_import_v2");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Default', 'default') ON CONFLICT DO NOTHING",
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, 'Groceries', '#000000', 'expense'), (1, 'Salary', '#000000', 'income')
     ON CONFLICT DO NOTHING`,
  );
  ({ previewImport } = await import("@/server/lib/import/preview"));
  ({ saveImport } = await import("@/server/lib/import/save"));
  ({ deleteImportBatch, getImportBatch } = await import("@/server/db/queries/imports"));
  ({ upsertImportAccountBalance } = await import("@penny/db"));
  ({ normalizeImportRow } = await import("@/lib/import/normalize"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

async function createAccount(
  provider: string,
  kind: "bank" | "card" | "other",
  number: string,
  label: string,
  currency = "ILS",
) {
  const result = await pg.owner.query(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES (1, $1, $2, $3, $4, $5) RETURNING id::text AS id, number, provider, currency, kind`,
    [provider, kind, number, label, currency],
  );
  const row = result.rows[0];
  return {
    id: Number(row.id),
    number: row.number as string,
    provider: row.provider as string,
    currency: row.currency as string,
    kind: row.kind as string,
  };
}

const draft = (
  date: string,
  description: string,
  amount: string,
  extra: Record<string, unknown> = {},
) => ({
  rowIndex: Math.floor(Math.random() * 10_000),
  include: true,
  date,
  processedDate: null,
  description,
  amount,
  kind: "auto" as const,
  accountId: 1,
  accountRaw: "",
  categoryId: null,
  categoryName: null,
  categoryRaw: null,
  tags: [] as string[],
  owner: null,
  businessSharePct: 0,
  memo: null,
  originalAmount: null,
  originalCurrency: null,
  installmentNumber: null,
  installmentTotal: null,
  identifier: null,
  balance: null,
  sourceRef: "test",
  ...extra,
});

function rowsFor(accountId: number) {
  const ctx = {
    dateOrder: "dmy" as const,
    signConvention: "bankSigned" as const,
    accountKind: "bank" as const,
    accountId,
    accountCurrency: "ILS",
    today: "2026-11-26",
  };
  const rows = [
    normalizeImportRow(draft("01/02/2024", "שופרסל דיל", "-84.90"), ctx).row!,
    normalizeImportRow(draft("02/02/2024", "משכורת", "9000", { kind: "auto" as const }), {
      ...ctx,
      accountKind: "other" as const,
    }).row!,
    normalizeImportRow(draft("03/02/2024", "העברה", "-50"), ctx).row!,
  ];
  return rows.map((row, index) => ({ ...row, rowIndex: index + 1, accountId }));
}

async function countRows(sql: string, params: SqlValue[] = []): Promise<number> {
  const result = await pg.owner.query(sql, params);
  const row = result.rows[0] as Record<string, unknown>;
  return Number(Object.values(row)[0] ?? 0);
}

describe("saveImport", () => {
  it("saves, categorizes, dedupes and undoes without orphans", async () => {
    const account = await createAccount("leumi", "bank", "1234", "Leumi 1234");
    const rows = rowsFor(account.id);
    const preview = await previewImport(1, account.id, rows);
    expect(preview.summary.ready).toBe(3);
    expect(preview.summary.autoCategorized).toBeGreaterThan(0);

    const saved = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
    });
    expect(saved.added).toBe(3);
    expect(saved.batchId).toBeGreaterThan(0);

    const stored = (
      await pg.owner.query(
        `SELECT description, kind, category_id::text AS "categoryId", category_origin AS "categoryOrigin",
                account_id::text AS "accountId", origin, import_batch_id::text AS "batchId",
                memo_source AS "memoSource"
           FROM transactions WHERE import_batch_id = $1 ORDER BY date`,
        [saved.batchId],
      )
    ).rows as {
      description: string;
      kind: string;
      categoryId: string | null;
      categoryOrigin: string;
      accountId: string;
      origin: string;
      batchId: string;
      memoSource: string;
    }[];
    expect(stored).toHaveLength(3);
    expect(Number(stored[0].accountId)).toBe(account.id);
    expect(stored[0]).toMatchObject({ kind: "expense", origin: "file" });
    expect(stored[0].categoryId).not.toBeNull();
    expect(stored[1].kind).toBe("income");
    // A generic transfer is not guessed into a category.
    expect(stored[2].categoryId).toBeNull();
    expect(stored[2].kind).toBe("expense");

    const again = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
    });
    expect(again.added).toBe(0);
    expect(again.duplicates).toBe(3);

    const undone = await deleteImportBatch(1, saved.batchId);
    expect(undone.removed).toBe(3);
    expect((await getImportBatch(1, saved.batchId))?.status).toBe("undone");
    expect(
      await countRows("SELECT COUNT(*) FROM transactions WHERE import_batch_id = $1", [
        saved.batchId,
      ]),
    ).toBe(0);
  });

  it("keeps an adopted row when the batch is undone", async () => {
    const account = await createAccount("hapoalim", "bank", "777", "Hapoalim 777");
    const rows = rowsFor(account.id).slice(0, 1);
    const saved = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
    });
    const txn = (
      await pg.owner.query("SELECT id::text AS id FROM transactions WHERE import_batch_id = $1", [
        saved.batchId,
      ])
    ).rows[0] as { id: string };
    await pg.owner.query(
      "UPDATE transactions SET origin = 'sync', adopted_at = now() WHERE id = $1",
      [Number(txn.id)],
    );
    const undone = await deleteImportBatch(1, saved.batchId);
    expect(undone.removed).toBe(0);
    expect(undone.keptAdopted).toBe(1);
    expect(
      await countRows("SELECT COUNT(*) FROM transactions WHERE id = $1", [Number(txn.id)]),
    ).toBe(1);
    const row = (
      await pg.owner.query("SELECT import_batch_id::text AS b FROM transactions WHERE id = $1", [
        Number(txn.id),
      ])
    ).rows[0] as { b: string | null };
    expect(row.b).toBeNull();
  });

  it("treats the same client token as the same save", async () => {
    const account = await createAccount("discount", "bank", "555", "Discount 555");
    const rows = rowsFor(account.id).slice(0, 2);
    const first = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
      clientToken: "token-1",
    });
    const second = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
      clientToken: "token-1",
    });
    expect(second.batchId).toBe(first.batchId);
    expect(second.added).toBe(first.added);
    expect(
      await countRows("SELECT COUNT(*) FROM transactions WHERE account_id = $1", [account.id]),
    ).toBe(first.added);
  });

  it("rejects a row with a category of the wrong kind as an error, not a guess", async () => {
    const account = await createAccount("mizrahi", "bank", "999", "Mizrahi 999");
    const income = (
      await pg.owner.query(
        "SELECT id::text AS id FROM categories WHERE workspace_id = 1 AND kind = 'income' LIMIT 1",
      )
    ).rows[0] as { id: string };
    const row = rowsFor(account.id)[0];
    row.categoryId = Number(income.id);
    row.categorySource = "user";
    const saved = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows: [row],
    });
    expect(saved.errors).toBe(1);
    expect(saved.added).toBe(0);
  });
});

it("does not treat an unlinked row from another provider as a duplicate", async () => {
  const account = await createAccount("leumi", "bank", "8888", "Leumi 8888");
  const run = await pg.owner.query(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, 'hapoalim', 'completed', '1970-01-01', '2026-01-01') RETURNING id::text AS id`,
  );
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, description, type, status, provider, sync_run_id, dedup_hash, kind)
     VALUES (1, '8888', '2026-05-05', '2026-05-05', -100, 'ILS', -100, 'Same shop',
             'normal', 'completed', 'hapoalim', $1, 'unlinked-other-provider', 'expense')`,
    [Number(run.rows[0].id)],
  );
  const row = normalizeImportRow(draft("05/05/2026", "Same shop", "-100"), {
    dateOrder: "dmy",
    signConvention: "bankSigned",
    accountKind: "bank",
    accountId: account.id,
    accountCurrency: "ILS",
    today: "2026-11-26",
  }).row!;
  const saved = await saveImport({
    workspaceId: 1,
    accountId: account.id,
    origin: "upload",
    rows: [{ ...row, rowIndex: 1, accountId: account.id }],
  });
  expect(saved.added).toBe(1);
});

it("keeps equal rows on two providers with the same account number", async () => {
  const leumi = await createAccount("leumi", "bank", "9999", "Leumi 9999");
  const hapoalim = await createAccount("hapoalim", "bank", "9999", "Hapoalim 9999");
  const rowFor = (accountId: number) => {
    const normalized = normalizeImportRow(draft("04/02/2024", "Same row", "-30"), {
      dateOrder: "dmy",
      signConvention: "bankSigned",
      accountKind: "bank",
      accountId,
      accountCurrency: "ILS",
      today: "2026-11-26",
    }).row!;
    return [{ ...normalized, rowIndex: 1, accountId }];
  };

  const first = await saveImport({
    workspaceId: 1,
    accountId: leumi.id,
    origin: "upload",
    rows: rowFor(leumi.id),
  });
  const second = await saveImport({
    workspaceId: 1,
    accountId: hapoalim.id,
    origin: "upload",
    rows: rowFor(hapoalim.id),
  });

  expect(first.added).toBe(1);
  expect(second.added).toBe(1);
  const hashes = (
    await pg.owner.query(
      "SELECT dedup_hash AS hash, dedup_hash_legacy AS legacy FROM transactions WHERE account_id = ANY($1::bigint[])",
      [[leumi.id, hapoalim.id]],
    )
  ).rows as { hash: string; legacy: string }[];
  expect(hashes).toHaveLength(2);
  expect(hashes[0].hash).not.toBe(hashes[1].hash);
  expect(hashes[0].legacy).toBe(hashes[1].legacy);
});

describe("saveImport replay and atomicity", () => {
  it("resolves a client token before the file hash and reruns failed post-commit work", async () => {
    const account = await createAccount("leumi", "bank", "token-account", "Token account");
    const rows = rowsFor(account.id);
    const first = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
      clientToken: "token-before-hash",
      fileSha256: "sha-token-before-hash",
    });
    expect(first.added).toBe(3);

    await pg.owner.query("UPDATE import_batches SET post_commit_status = 'failed' WHERE id = $1", [
      first.batchId,
    ]);
    const replay = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
      clientToken: "token-before-hash",
      fileSha256: "sha-token-before-hash",
    });
    expect(replay.batchId).toBe(first.batchId);
    expect((await getImportBatch(1, first.batchId))?.postCommitStatus).toBe("completed");
    expect(
      await countRows("SELECT COUNT(*) FROM transactions WHERE import_batch_id = $1", [
        first.batchId,
      ]),
    ).toBe(3);
  });

  it("resumes a tokenless retry of an unfinished post-commit batch", async () => {
    const account = await createAccount("leumi", "bank", "resume-account", "Resume account");
    const rows = rowsFor(account.id);
    const first = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
      fileSha256: "sha-resume-tokenless",
    });
    await pg.owner.query("UPDATE import_batches SET post_commit_status = 'failed' WHERE id = $1", [
      first.batchId,
    ]);
    const retry = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
      fileSha256: "sha-resume-tokenless",
    });
    expect(retry.batchId).toBe(first.batchId);
    expect((await getImportBatch(1, first.batchId))?.postCommitStatus).toBe("completed");
    expect(
      await countRows("SELECT COUNT(*) FROM transactions WHERE import_batch_id = $1", [
        first.batchId,
      ]),
    ).toBe(3);
  });

  it("rolls back the batch marker when a row write fails", async () => {
    const account = await createAccount("leumi", "bank", "rollback-account", "Rollback account");
    const rows = rowsFor(account.id);
    rows[0].description = "__force_insert_failure__";
    await pg.owner.query(`
      CREATE OR REPLACE FUNCTION penny_force_import_failure() RETURNS trigger AS $$
      BEGIN
        IF NEW.description = '__force_insert_failure__' THEN
          RAISE EXCEPTION 'forced failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await pg.owner.query(`
      CREATE TRIGGER force_import_failure BEFORE INSERT ON transactions
      FOR EACH ROW EXECUTE FUNCTION penny_force_import_failure()
    `);
    try {
      await expect(
        saveImport({
          workspaceId: 1,
          accountId: account.id,
          origin: "upload",
          rows,
          clientToken: "atomic-failure-token",
        }),
      ).rejects.toBeTruthy();
    } finally {
      await pg.owner.query("DROP TRIGGER IF EXISTS force_import_failure ON transactions");
      await pg.owner.query("DROP FUNCTION IF EXISTS penny_force_import_failure()");
    }
    expect(
      await countRows("SELECT COUNT(*) FROM import_batches WHERE client_token = $1", [
        "atomic-failure-token",
      ]),
    ).toBe(0);
  });

  it("keeps a repeated row after its twin was stored", async () => {
    const account = await createAccount("leumi", "bank", "repeat-save", "Repeat save");
    const [row] = rowsFor(account.id);
    const first = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows: [row],
    });
    expect(first.added).toBe(1);

    const second = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows: [row, { ...row, rowIndex: row.rowIndex + 1000 }],
    });
    expect(second.added).toBe(1);
    expect(second.duplicates).toBe(1);
    const stored = (
      await pg.owner.query(
        "SELECT dedup_sequence AS seq FROM transactions WHERE account_id = $1 ORDER BY dedup_sequence",
        [account.id],
      )
    ).rows as { seq: number }[];
    expect(stored.map((entry) => Number(entry.seq))).toEqual([0, 1]);
  });

  it("restores the previous balance and forgets merchant memory learned only from the batch", async () => {
    const account = await createAccount("leumi", "bank", "undo-balance", "Undo balance");
    await pg.owner.query(
      `INSERT INTO account_balances
         (workspace_id, provider, account_number, balance, account_id, source, as_of)
       VALUES (1, 'leumi', 'undo-balance', 1000, $1, 'manual', '2026-01-01')`,
      [account.id],
    );
    const rows = rowsFor(account.id).map((row, index) => ({
      ...row,
      description: `Undo merchant ${account.id} ${index}`,
    }));
    const saved = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
      balance: { value: 500, asOf: "2026-11-30" },
    });
    expect(saved.added).toBe(3);
    const balanceRow = (
      await pg.owner.query(
        `SELECT balance::text AS balance, source, as_of::text AS "asOf"
           FROM account_balances WHERE workspace_id = 1 AND account_id = $1`,
        [account.id],
      )
    ).rows[0];
    expect(Number(balanceRow.balance)).toBe(500);
    expect(balanceRow).toMatchObject({ source: "file", asOf: "2026-11-30" });

    const key = normalizeMerchant(rows[0].description);
    const category = (
      await pg.owner.query(
        "SELECT id::text AS id FROM categories WHERE workspace_id = 1 AND kind = 'expense' LIMIT 1",
      )
    ).rows[0] as { id: string };
    await pg.owner.query(
      `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
       VALUES (1, $1, $2, 'expense', 'user')
       ON CONFLICT (workspace_id, merchant_key) DO UPDATE SET category_id = EXCLUDED.category_id,
         kind = EXCLUDED.kind, source = EXCLUDED.source`,
      [key, Number(category.id)],
    );

    expect((await deleteImportBatch(1, saved.batchId)).removed).toBe(3);
    const restored = (
      await pg.owner.query(
        `SELECT balance::text AS balance, source, as_of::text AS "asOf"
           FROM account_balances WHERE workspace_id = 1 AND account_id = $1`,
        [account.id],
      )
    ).rows[0];
    expect(Number(restored.balance)).toBe(1000);
    expect(restored).toMatchObject({ source: "manual", asOf: "2026-01-01" });
    expect(
      await countRows(
        "SELECT COUNT(*) FROM merchant_categories WHERE workspace_id = 1 AND merchant_key = $1",
        [key],
      ),
    ).toBe(0);
  });

  it("resumes a batch by id after its post-commit pass failed", async () => {
    const account = await createAccount("leumi", "bank", "resume-by-id", "Resume by id");
    const rows = rowsFor(account.id);
    const first = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
    });
    expect(first.added).toBe(3);
    await pg.owner.query("UPDATE import_batches SET post_commit_status = 'failed' WHERE id = $1", [
      first.batchId,
    ]);

    const resumed = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
      resumeBatchId: first.batchId,
    });
    expect(resumed.batchId).toBe(first.batchId);
    expect((await getImportBatch(1, first.batchId))?.postCommitStatus).toBe("completed");
    expect(
      await countRows("SELECT COUNT(*) FROM transactions WHERE import_batch_id = $1", [
        first.batchId,
      ]),
    ).toBe(3);
  });
});

describe("import balance undo", () => {
  it("removes the balance the import created", async () => {
    const account = await createAccount("leumi", "bank", "7001", "Leumi 7001");
    const rows = rowsFor(account.id).slice(0, 1);
    const saved = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows,
      balance: { value: 1000, asOf: "2026-05-31" },
    });
    const balance = (
      await pg.owner.query(
        "SELECT balance::text AS balance FROM account_balances WHERE workspace_id = 1 AND account_id = $1",
        [account.id],
      )
    ).rows[0];
    expect(Number(balance.balance)).toBe(1000);
    await deleteImportBatch(1, saved.batchId);
    expect(
      await countRows(
        "SELECT COUNT(*) FROM account_balances WHERE workspace_id = 1 AND account_id = $1",
        [account.id],
      ),
    ).toBe(0);
  });

  it("keeps a newer synced balance instead of rolling it back", async () => {
    const account = await createAccount("leumi", "bank", "7003", "Leumi 7003");
    await pg.owner.query(
      `INSERT INTO account_balances
         (workspace_id, provider, account_number, balance, account_id, source, as_of)
       VALUES (1, 'leumi', '7003', 1000, $1, 'manual', '2026-01-01')`,
      [account.id],
    );
    const saved = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows: rowsFor(account.id).slice(0, 1),
      balance: { value: 900, asOf: "2026-05-31" },
    });

    // Use the production sync writer, not a hand-written source column.
    await upsertImportAccountBalance(pg.owner, "1", {
      accountId: account.id,
      provider: "leumi",
      accountNumber: "7003",
      balance: 1234,
      source: "sync",
      asOf: new Date().toISOString().slice(0, 10),
    });

    const undone = await deleteImportBatch(1, saved.batchId);
    expect(undone.removed).toBe(1);
    expect(undone.balanceWarning).toContain("newer synced balance");
    const row = (
      await pg.owner.query(
        "SELECT balance::text AS balance, source FROM account_balances WHERE workspace_id = 1 AND account_id = $1",
        [account.id],
      )
    ).rows[0];
    expect(Number(row.balance)).toBe(1234);
    expect(row.source).toBe("sync");
  });

  it("puts the previous balance back even if a later action removed the row", async () => {
    const account = await createAccount("leumi", "bank", "7002", "Leumi 7002");
    await pg.owner.query(
      `INSERT INTO account_balances
         (workspace_id, provider, account_number, balance, account_id, source, as_of, updated_at)
       VALUES (1, 'leumi', '7002', 500, $1, 'sync', '2026-05-01', now())`,
      [account.id],
    );
    const saved = await saveImport({
      workspaceId: 1,
      accountId: account.id,
      origin: "upload",
      rows: rowsFor(account.id).slice(0, 1),
      balance: { value: 900, asOf: "2026-05-31" },
    });
    // Simulate a later action that deleted the row before the user pressed undo.
    await pg.owner.query(
      "DELETE FROM account_balances WHERE workspace_id = 1 AND account_id = $1",
      [account.id],
    );
    await deleteImportBatch(1, saved.batchId);
    const row = (
      await pg.owner.query(
        "SELECT balance::text AS balance, source FROM account_balances WHERE workspace_id = 1 AND account_id = $1",
        [account.id],
      )
    ).rows[0];
    expect(Number(row.balance)).toBe(500);
    expect(row.source).toBe("sync");
  });
});
