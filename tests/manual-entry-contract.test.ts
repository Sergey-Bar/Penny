import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import {
  createCapturedCharge,
  createManualTransaction,
  updateTransactionFields,
} from "@/server/db/queries/manual-transactions";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
let sequence = 0;

type ContractRow = {
  description: string;
  description_source: string;
  merchant_key: string | null;
  memo: string | null;
  memo_source: string;
  account_number: string;
  credential_id: number | null;
  charged_amount: number;
};

async function fixture() {
  sequence += 1;
  const wsRow = await pg.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id",
    [`Contract ${sequence}`, `contract-${sequence}`],
  );
  const ws = Number(wsRow!.id);
  const leaf = await pg.owner.get<{ id: string }>(
    `INSERT INTO categories (workspace_id, name, kind, color, icon)
     VALUES ($1, 'Expense', 'expense', '#000000', 'circle') RETURNING id::text AS id`,
    [ws],
  );
  const run = await pg.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES ($1, 'max', 'completed', '2026-01-01', '2026-11-01') RETURNING id::text AS id`,
    [ws],
  );
  const credential = async (label: string) => {
    const row = await pg.owner.get<{ id: string }>(
      `INSERT INTO bank_credentials
         (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES ($1, 'max', $2, decode('00', 'hex'), decode('00', 'hex'), decode('00', 'hex'))
       RETURNING id::text AS id`,
      [ws, label],
    );
    return Number(row!.id);
  };
  const cred1 = await credential("first");
  const cred2 = await credential("second");
  let bankSequence = 0;
  const bank = async (account: string, credentialId: number | null = null) => {
    bankSequence += 1;
    const row = await pg.owner.get<{ id: string }>(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, credential_id,
          sync_run_id, dedup_hash, kind)
       VALUES ($1, $2, '2026-11-01', '2026-11-01', -100, 'ILS', -100, 'ILS', 'Bank row',
               'normal', 'completed', 'max', $3, $4, $5, 'expense')
       RETURNING id::text AS id`,
      [ws, account, credentialId, Number(run!.id), `bank-${sequence}-${bankSequence}`],
    );
    return Number(row!.id);
  };
  const bank1 = await bank("1111", cred1);
  const bank2 = await bank("5678", cred2);
  const row = async (id: number): Promise<ContractRow | undefined> => {
    const found = await pg.owner.get<{
      description: string;
      description_source: string;
      merchant_key: string | null;
      memo: string | null;
      memo_source: string;
      account_number: string;
      credential_id: string | null;
      charged_amount: string;
    }>(
      `SELECT description, description_source, merchant_key, memo, memo_source, account_number,
              credential_id::text AS credential_id, charged_amount::text AS charged_amount
         FROM transactions WHERE workspace_id = $1 AND id = $2`,
      [ws, id],
    );
    return found
      ? {
          ...found,
          credential_id: found.credential_id == null ? null : Number(found.credential_id),
          charged_amount: Number(found.charged_amount),
        }
      : undefined;
  };
  return {
    ws,
    run: Number(run!.id),
    expense: Number(leaf!.id),
    cred1,
    cred2,
    bank1,
    bank2,
    bank,
    row,
  };
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_manual_entry");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const base = { kind: "expense", amount: 42.5, date: "2026-11-10", description: "Coffee" };

describe("manual entry contract", () => {
  it("a renamed description refreshes merchant_key and is marked as user text", async () => {
    const { ws, bank1, row } = await fixture();
    await updateTransactionFields(ws, bank1, { description: "Supermarket" }, [], pg.owner);
    expect(await row(bank1)).toMatchObject({
      description: "Supermarket",
      description_source: "user",
      merchant_key: "supermarket",
    });
  });

  it("editing a note on a bank row marks it user, so a later sync keeps it", async () => {
    const { ws, bank1, row } = await fixture();
    await updateTransactionFields(ws, bank1, { memo: "keep me" }, [], pg.owner);
    expect(await row(bank1)).toMatchObject({ memo: "keep me", memo_source: "user" });
    await updateTransactionFields(ws, bank1, { memo: null }, [], pg.owner);
    expect(await row(bank1)).toMatchObject({ memo: null, memo_source: "user" });
  });

  it("changing the account moves the row to that account's credential", async () => {
    const { ws, expense, cred1, cred2, row } = await fixture();
    const id = await createManualTransaction(
      ws,
      { ...base, categoryId: expense, account: "1111" },
      [],
      pg.owner,
    );
    expect(await row(id)).toMatchObject({ account_number: "1111", credential_id: cred1 });
    await updateTransactionFields(ws, id, { account: "5678" }, [], pg.owner);
    expect(await row(id)).toMatchObject({ account_number: "5678", credential_id: cred2 });
    await updateTransactionFields(ws, id, { account: "cash" }, [], pg.owner);
    expect(await row(id)).toMatchObject({ account_number: "cash", credential_id: null });
  });

  it("does not edit a row that belongs to another workspace", async () => {
    const { bank1 } = await fixture();
    const other = await pg.owner.get<{ id: string }>(
      "INSERT INTO workspaces (name, slug) VALUES ('Other', $1) RETURNING id::text AS id",
      [`other-${sequence}`],
    );
    await expect(
      updateTransactionFields(Number(other!.id), bank1, { amount: 10 }, [], pg.owner),
    ).rejects.toThrow(/not found/);
  });

  it("rounds a three-decimal card text to agorot instead of rejecting it", async () => {
    const { ws, row } = await fixture();
    const id = await createCapturedCharge(
      ws,
      {
        amount: 12.345,
        description: "Coffee",
        date: "2026-11-10",
        last4: "1111",
      },
      pg.owner,
    );
    expect(await row(id)).toMatchObject({ charged_amount: -12.35, account_number: "1111" });
  });

  it("does not guess between two cards that end with the same four digits", async () => {
    const { ws, bank, row } = await fixture();
    await bank("9991111");
    const ambiguous = await createCapturedCharge(
      ws,
      {
        amount: 10,
        description: "Coffee",
        date: "2026-11-10",
        last4: "1111",
      },
      pg.owner,
    );
    expect((await row(ambiguous))?.account_number).toBe("cash");
  });

  it("matches the last four digits exactly, not as a LIKE pattern", async () => {
    const { ws, bank, row } = await fixture();
    await bank("12340");
    const id = await createCapturedCharge(
      ws,
      {
        amount: 10,
        description: "Coffee",
        date: "2026-11-10",
        last4: "2340",
      },
      pg.owner,
    );
    expect((await row(id))?.account_number).toBe("12340");
  });
});
