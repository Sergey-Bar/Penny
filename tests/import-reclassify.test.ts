import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isCardBill } from "@/lib/import/patterns";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let createImportBatch: typeof import("@/server/db/queries/imports").createImportBatch;
let createLegacySyncRun: typeof import("@/server/db/queries/imports").createLegacySyncRun;
let reclassifyBatch: typeof import("@/server/lib/import/reclassify").reclassifyBatch;
const CARD_BILL = "\u05d7\u05d9\u05d5\u05d1 \u05db\u05e8\u05d8\u05d9\u05e1";

beforeAll(async () => {
  pg = await createTestDatabase("penny_reclass");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    `INSERT INTO workspaces (id, name, slug) VALUES (1, 'Default', 'default') ON CONFLICT DO NOTHING`,
  );
  await pg.owner.query(
    `SELECT setval(pg_get_serial_sequence('workspaces', 'id'), GREATEST((SELECT MAX(id) FROM workspaces), 1))`,
  );
  ({ createImportBatch, createLegacySyncRun } = await import("@/server/db/queries/imports"));
  ({ reclassifyBatch } = await import("@/server/lib/import/reclassify"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

async function insertTxn(input: {
  accountId: number;
  accountNumber: string;
  date: string;
  description: string;
  chargedAmount: number;
  batchId: number;
  syncRunId: number;
  hash: string;
  kind?: string;
  currency?: string;
  workspaceId?: number;
}): Promise<number> {
  const result = await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, account_id, date, processed_date, original_amount,
        original_currency, charged_amount, charged_currency, description, type, status, provider,
        sync_run_id, dedup_hash, kind, kind_source, category_origin, import_batch_id)
     VALUES ($1, $2, $3, $4, $4, $5, $6, $5, $6, $7, 'normal', 'completed', 'file', $8, $9,
             $10, 'default', 'none', $11)
     RETURNING id::text AS id`,
    [
      input.workspaceId ?? 1,
      input.accountNumber,
      input.accountId,
      input.date,
      input.chargedAmount,
      input.currency ?? "ILS",
      input.description,
      input.syncRunId,
      input.hash,
      input.kind ?? "expense",
      input.batchId,
    ],
  );
  return Number(result.rows[0].id);
}

async function isolatedWorkspace(): Promise<number> {
  const existing = await pg.owner.query(
    "SELECT id::text AS id FROM workspaces WHERE slug = 'reclassify-isolated'",
  );
  if (existing.rows[0]) return Number(existing.rows[0].id);
  const inserted = await pg.owner.query(
    "INSERT INTO workspaces (name, slug) VALUES ('Reclassify isolated', 'reclassify-isolated') RETURNING id::text AS id",
  );
  return Number(inserted.rows[0].id);
}

async function fixture(workspaceId = 1) {
  const syncRunId = await createLegacySyncRun(workspaceId, "statement.csv");
  const bank = await pg.owner.query(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES ($1, 'file', 'bank', $2, 'Bank 1111', 'ILS')
     ON CONFLICT (workspace_id, provider, number, currency)
     DO UPDATE SET label = EXCLUDED.label
     RETURNING id::text AS id, number`,
    [workspaceId, `1111-${workspaceId}`],
  );
  const card = await pg.owner.query(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES ($1, 'file', 'card', $2, 'Card 2222', 'ILS')
     ON CONFLICT (workspace_id, provider, number, currency)
     DO UPDATE SET label = EXCLUDED.label
     RETURNING id::text AS id, number`,
    [workspaceId, `2222-${workspaceId}`],
  );
  const bankAccount = { id: Number(bank.rows[0].id), number: bank.rows[0].number as string };
  const cardAccount = { id: Number(card.rows[0].id), number: card.rows[0].number as string };
  const batchId = await createImportBatch({
    workspaceId,
    accountId: bankAccount.id,
    syncRunId,
    origin: "upload",
  });
  return { syncRunId, bank: bankAccount, card: cardAccount, batchId };
}

async function kindOf(hash: string, workspaceId = 1): Promise<string | undefined> {
  const result = await pg.owner.query(
    "SELECT kind FROM transactions WHERE workspace_id = $1 AND dedup_hash = $2",
    [workspaceId, hash],
  );
  return result.rows[0]?.kind as string | undefined;
}

describe("reclassifyTransactions", () => {
  it("keeps a card bill as a transfer when several charges cover it", async () => {
    const { syncRunId, bank, card, batchId } = await fixture();
    await insertTxn({
      accountId: bank.id,
      accountNumber: bank.number,
      date: "2026-05-10",
      description: "\u05d7\u05d9\u05d5\u05d1 \u05db\u05e8\u05d8\u05d9\u05e1",
      chargedAmount: -1000,
      batchId,
      syncRunId,
      hash: "bill-1",
    });
    for (const [index, charge] of [400, 600].entries()) {
      await insertTxn({
        accountId: card.id,
        accountNumber: card.number,
        date: `2026-05-0${index + 1}`,
        description: `Purchase ${index + 1}`,
        chargedAmount: -charge,
        batchId,
        syncRunId,
        hash: `charge-${index + 1}`,
      });
    }

    await reclassifyBatch(1, batchId);

    expect(await kindOf("bill-1")).toBe("transfer");
    expect([await kindOf("charge-1"), await kindOf("charge-2")]).toEqual(["expense", "expense"]);
  });

  it("does not pair a row with an opposite row on the same account number", async () => {
    const { syncRunId, bank, batchId } = await fixture();
    await insertTxn({
      accountId: bank.id,
      accountNumber: bank.number,
      date: "2026-06-01",
      description: "\u05d4\u05e2\u05d1\u05e8\u05d4 \u05d1\u05e0\u05e7\u05d0\u05d9\u05ea",
      chargedAmount: -100,
      batchId,
      syncRunId,
      hash: "transfer-current",
    });
    await insertTxn({
      accountId: bank.id,
      accountNumber: bank.number,
      date: "2026-06-02",
      description: "\u05d4\u05e2\u05d1\u05e8\u05d4 \u05d1\u05e0\u05e7\u05d0\u05d9\u05ea",
      chargedAmount: 100,
      batchId,
      syncRunId,
      hash: "transfer-opposite",
    });
    // The opposite row is unlinked but carries the same account number.
    await pg.owner.query(
      "UPDATE transactions SET account_id = NULL WHERE dedup_hash = 'transfer-opposite'",
    );

    await reclassifyBatch(1, batchId);

    expect(await kindOf("transfer-current")).toBe("expense");
  });

  it("does not treat a same-amount charge in another currency as coverage", async () => {
    const workspaceId = await isolatedWorkspace();
    const { syncRunId, bank, card, batchId } = await fixture(workspaceId);
    expect(isCardBill(CARD_BILL)).toBe(true);
    await insertTxn({
      workspaceId,
      accountId: bank.id,
      accountNumber: bank.number,
      date: "2026-05-10",
      description: CARD_BILL,
      chargedAmount: -1000,
      batchId,
      syncRunId,
      hash: "bill-currency",
    });
    await insertTxn({
      workspaceId,
      accountId: card.id,
      accountNumber: card.number,
      date: "2026-05-01",
      description: "USD purchase",
      chargedAmount: -1000,
      currency: "USD",
      batchId,
      syncRunId,
      hash: "charge-currency",
    });

    await reclassifyBatch(workspaceId, batchId);

    expect(await kindOf("bill-currency", workspaceId)).toBe("expense");
  });

  it("does not treat charges after the bill date as coverage", async () => {
    const workspaceId = await isolatedWorkspace();
    const { syncRunId, bank, card, batchId } = await fixture(workspaceId);
    expect(isCardBill(CARD_BILL)).toBe(true);
    await insertTxn({
      workspaceId,
      accountId: bank.id,
      accountNumber: bank.number,
      date: "2026-04-10",
      description: CARD_BILL,
      chargedAmount: -1000,
      batchId,
      syncRunId,
      hash: "bill-late",
    });
    for (const [index, charge] of [400, 600].entries()) {
      await insertTxn({
        workspaceId,
        accountId: card.id,
        accountNumber: card.number,
        date: `2026-04-2${index}`,
        description: `Late purchase ${index + 1}`,
        chargedAmount: -charge,
        batchId,
        syncRunId,
        hash: `charge-late-${index + 1}`,
      });
    }

    await reclassifyBatch(workspaceId, batchId);

    expect(await kindOf("bill-late", workspaceId)).toBe("expense");
  });
});
