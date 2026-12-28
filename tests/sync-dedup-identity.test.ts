import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NormalizedRow } from "@/lib/import/types";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let saveImport: typeof import("@/server/lib/import/save").saveImport;
let insertFileImport: typeof import("@/server/db/queries/imports").insertFileImport;

beforeAll(async () => {
  pg = await createTestDatabase("penny_sync_identity");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Sync', 'sync') ON CONFLICT DO NOTHING",
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, 'Groceries', '#000000', 'expense') ON CONFLICT DO NOTHING`,
  );
  ({ saveImport } = await import("@/server/lib/import/save"));
  ({ insertFileImport } = await import("@/server/db/queries/imports"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const txn = {
  date: "2026-11-20",
  description: "Same merchant",
  amount: 50,
};

async function account(provider: string, number: string) {
  const result = await pg.owner.query(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES (1, $1, 'bank', $2, $3, 'ILS') RETURNING id::text AS id, provider`,
    [provider, number, `${provider} ${number}`],
  );
  return { id: Number(result.rows[0].id), provider: result.rows[0].provider as string };
}

const row = (accountId: number, overrides: Record<string, unknown> = {}): NormalizedRow => ({
  rowIndex: 1,
  date: txn.date,
  processedDate: txn.date,
  description: txn.description,
  amount: txn.amount,
  kind: "expense",
  signedAmount: -txn.amount,
  refund: false,
  accountId,
  categoryId: null,
  categorySource: "none",
  tags: [],
  owner: null,
  businessSharePct: 0,
  memo: null,
  originalAmount: txn.amount,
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

describe("sync dedup account identity", () => {
  it("stores the same row on two providers that share an account number", async () => {
    const leumi = await account("leumi", "5555");
    const hapoalim = await account("hapoalim", "5555");
    const first = await saveImport({
      workspaceId: 1,
      accountId: leumi.id,
      origin: "upload",
      rows: [row(leumi.id)],
    });
    const second = await saveImport({
      workspaceId: 1,
      accountId: hapoalim.id,
      origin: "upload",
      rows: [row(hapoalim.id)],
    });
    expect(first).toMatchObject({ added: 1 });
    expect(second).toMatchObject({ added: 1 });
    const rows = (
      await pg.owner.query(
        `SELECT provider, account_id::text AS "accountId", dedup_hash AS hash
           FROM transactions WHERE workspace_id = 1 AND account_number = '5555'
           ORDER BY provider`,
      )
    ).rows as { provider: string; accountId: string; hash: string }[];
    expect(rows.map((r) => r.provider)).toEqual(["file", "file"]);
    expect(new Set(rows.map((r) => r.hash)).size).toBe(2);
    const accounts = (
      await pg.owner.query(
        "SELECT id::text AS id, provider FROM accounts WHERE workspace_id = 1 AND number = '5555'",
      )
    ).rows as { id: string; provider: string }[];
    const rowAccountIds = new Set(rows.map((r) => r.accountId));
    expect(rowAccountIds).toEqual(new Set(accounts.map((a) => a.id)));
  });

  it("updates rather than duplicates when the provider syncs again", async () => {
    const leumi = (
      await pg.owner.query(
        "SELECT id::text AS id FROM accounts WHERE workspace_id = 1 AND provider = 'leumi' AND number = '5555'",
      )
    ).rows[0] as { id: string };
    const again = await saveImport({
      workspaceId: 1,
      accountId: Number(leumi.id),
      origin: "upload",
      rows: [row(Number(leumi.id))],
    });
    expect(again.added).toBe(0);
    expect(again.duplicates).toBe(1);
    const count = await pg.owner.query(
      "SELECT COUNT(*)::text AS n FROM transactions WHERE workspace_id = 1 AND account_number = '5555'",
    );
    expect(Number(count.rows[0].n)).toBe(2);
  });

  it("matches a legacy and an identity occurrence without inserting a third copy", async () => {
    const leumi = await account("leumi", "6666");
    const repeatRow = row(leumi.id, {
      date: "2026-12-01",
      processedDate: "2026-12-01",
      description: "Repeat purchase",
      amount: 77,
      originalAmount: -77,
      signedAmount: -77,
    });
    const first = await saveImport({
      workspaceId: 1,
      accountId: leumi.id,
      origin: "upload",
      rows: [repeatRow],
    });
    expect(first.added).toBe(1);

    const file = await insertFileImport(1, "6666", [
      { date: "2026-12-01", description: "Repeat purchase", amount: -77, seq: 0 },
      { date: "2026-12-01", description: "Repeat purchase", amount: -77, seq: 1 },
    ]);
    expect(file.added).toBe(1);

    const again = await saveImport({
      workspaceId: 1,
      accountId: leumi.id,
      origin: "upload",
      rows: [repeatRow, { ...repeatRow, rowIndex: 2 }],
    });
    expect(again.added).toBe(0);
    expect(again.duplicates).toBe(2);

    const count = await pg.owner.query(
      "SELECT COUNT(*)::text AS n FROM transactions WHERE workspace_id = 1 AND account_number = '6666'",
    );
    expect(Number(count.rows[0].n)).toBe(2);
  });
});
