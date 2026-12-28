import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import {
  createManualTransaction,
  deleteManualTransaction,
  updateTransactionFields,
} from "@/server/db/queries/manual-transactions";
import { purgeDeletedTransactions, restoreTransaction } from "@penny/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
let sequence = 0;

type ManualRow = {
  provider: string;
  account_number: string;
  date: string;
  description: string;
  kind: string;
  category_id: number | null;
  category_source: string | null;
  charged_amount: number;
  business_share_pct: number;
  personal_amount: number;
  is_excluded: boolean;
  deleted_at: string | null;
};

async function fixture() {
  sequence += 1;
  const wsRow = await pg.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id`,
    [`Manual ${sequence}`, `manual-${sequence}`],
  );
  const ws = Number(wsRow!.id);
  const leaf = async (kind: "expense" | "income") => {
    const row = await pg.owner.get<{ id: string }>(
      `INSERT INTO categories (workspace_id, name, kind, color, icon)
       VALUES ($1, $2, $3, '#000000', 'circle') RETURNING id::text AS id`,
      [ws, `${kind}-${sequence}`, kind],
    );
    return Number(row!.id);
  };
  const sync = await pg.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES ($1, 'hapoalim', 'completed', '2026-01-01', '2026-11-01') RETURNING id::text AS id`,
    [ws],
  );
  const bank = await pg.owner.get<{ id: string }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind)
     VALUES ($1, '123', '2026-11-01', '2026-11-01', -100, 'ILS', -100, 'ILS', 'Bank row',
             'normal', 'completed', 'hapoalim', $2, $3, 'expense')
     RETURNING id::text AS id`,
    [ws, Number(sync!.id), `h1-${sequence}`],
  );
  const get = async (id: number): Promise<ManualRow | undefined> => {
    const row = await pg.owner.get<{
      provider: string;
      account_number: string;
      date: string;
      description: string;
      kind: string;
      category_id: string | null;
      category_source: string | null;
      charged_amount: string;
      business_share_pct: number;
      personal_amount: string;
      is_excluded: boolean;
      deleted_at: string | null;
    }>(
      `SELECT provider, account_number, to_char(date, 'YYYY-MM-DD') AS date, description, kind,
              category_id::text AS category_id, category_source, charged_amount::text AS charged_amount,
              business_share_pct, personal_amount::text AS personal_amount, is_excluded,
              to_char(deleted_at, 'YYYY-MM-DD HH24:MI:SS') AS deleted_at
         FROM transactions WHERE workspace_id = $1 AND id = $2`,
      [ws, id],
    );
    return row
      ? {
          ...row,
          category_id: row.category_id == null ? null : Number(row.category_id),
          charged_amount: Number(row.charged_amount),
          personal_amount: Number(row.personal_amount),
        }
      : undefined;
  };
  return {
    ws,
    expense: await leaf("expense"),
    income: await leaf("income"),
    bankId: Number(bank!.id),
    get,
  };
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_manual_transactions");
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

describe("manual transactions", () => {
  it("creates a signed manual row with category, tags and account", async () => {
    const { ws, expense, income, get } = await fixture();
    const id = await createManualTransaction(
      ws,
      { ...base, categoryId: expense, tags: ["trip", "trip"], memo: "x" },
      [],
      pg.owner,
    );
    expect(await get(id)).toMatchObject({
      provider: "cash",
      charged_amount: -42.5,
      kind: "expense",
      category_id: expense,
      category_source: "user",
      account_number: "cash",
    });
    const tags = await pg.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM transaction_tags WHERE transaction_id = $1",
      [id],
    );
    expect(Number(tags!.n)).toBe(1);
    const inc = await createManualTransaction(
      ws,
      {
        kind: "income",
        amount: 1000,
        date: "2026-11-01",
        description: "Gift",
        categoryId: income,
        account: "123",
      },
      [],
      pg.owner,
    );
    expect(await get(inc)).toMatchObject({
      provider: "manual",
      charged_amount: 1000,
      account_number: "123",
    });
  });
  it("rejects bad input", async () => {
    const { ws, expense, income } = await fixture();
    for (const bad of [
      { ...base, amount: 0 },
      { ...base, amount: -5 },
      { ...base, amount: 1e8 },
      { ...base, amount: "5" },
      { ...base, date: "2026-02-30" },
      { ...base, date: "1980-01-01" },
      { ...base, description: "  " },
      { ...base, kind: "transfer" },
      { ...base, categoryId: income },
      { ...base, categoryId: 999999 },
      { ...base, account: "nope" },
      { ...base, owner: "ghost" },
      { amount: 5 },
      null,
      [],
    ])
      await expect(
        createManualTransaction(ws, bad as never, [], pg.owner),
        JSON.stringify(bad),
      ).rejects.toThrow();
    await expect(
      createManualTransaction(ws, { ...base, categoryId: expense }, [], pg.owner),
    ).resolves.toBeGreaterThan(0);
  });
  it("edits every field of a manual row; switching type clears the category", async () => {
    const { ws, expense, get } = await fixture();
    const id = await createManualTransaction(ws, { ...base, categoryId: expense }, [], pg.owner);
    await updateTransactionFields(
      ws,
      id,
      { amount: 10, date: "2026-11-02", description: "Tea" },
      [],
      pg.owner,
    );
    expect(await get(id)).toMatchObject({
      charged_amount: -10,
      date: "2026-11-02",
      description: "Tea",
      category_id: expense,
    });
    await updateTransactionFields(ws, id, { kind: "income" }, [], pg.owner);
    expect(await get(id)).toMatchObject({ charged_amount: 10, kind: "income", category_id: null });
  });
  it("bank rows: display fields only, never deleted", async () => {
    const { ws, expense, bankId, get } = await fixture();
    await updateTransactionFields(
      ws,
      bankId,
      { description: "Nicer name", memo: "note", categoryId: expense, excluded: true },
      [],
      pg.owner,
    );
    expect(await get(bankId)).toMatchObject({
      description: "Nicer name",
      charged_amount: -100,
      is_excluded: true,
      category_id: expense,
    });
    const bankRow = await pg.owner.get<{ memo: string }>(
      "SELECT memo FROM transactions WHERE workspace_id = $1 AND id = $2",
      [ws, bankId],
    );
    expect(bankRow).toEqual({ memo: "note" });
    for (const body of [
      { amount: 5 },
      { date: "2026-11-02" },
      { kind: "income" },
      { account: "cash" },
    ])
      await expect(
        updateTransactionFields(ws, bankId, body, [], pg.owner),
        JSON.stringify(body),
      ).rejects.toThrow(/bank/);
    await expect(deleteManualTransaction(ws, bankId, pg.owner)).rejects.toThrow(/hide/);
    expect(await get(bankId)).toBeDefined();
  });
  it("moves a deleted row to the trash, restores it, and purges after 30 days", async () => {
    const { ws, expense, get } = await fixture();
    const id = await createManualTransaction(
      ws,
      { ...base, categoryId: expense, tags: ["a"], businessSharePct: 25 },
      [],
      pg.owner,
    );
    await expect(deleteManualTransaction(ws + 100, id, pg.owner)).rejects.toThrow(/not found/);
    const snap = await deleteManualTransaction(ws, id, pg.owner);
    expect((await get(id))?.deleted_at).toBeTruthy();
    expect(snap).toMatchObject({ description: "Coffee", tags: ["a"] });

    expect(await restoreTransaction(pg.owner, String(ws), id)).toBe(true);
    expect((await get(id))?.deleted_at).toBeNull();

    await deleteManualTransaction(ws, id, pg.owner);
    await pg.owner.query(
      "UPDATE transactions SET deleted_at = now() - interval '40 days' WHERE workspace_id = $1 AND id = $2",
      [ws, id],
    );
    expect(await purgeDeletedTransactions(pg.owner, String(ws), 30)).toBe(1);
    expect(await get(id)).toBeUndefined();
  });

  it("keeps the snapshot usable to re-create the row", async () => {
    const { ws, expense, get } = await fixture();
    const id = await createManualTransaction(ws, { ...base, categoryId: expense }, [], pg.owner);
    const snap = await deleteManualTransaction(ws, id, pg.owner);
    const again = await createManualTransaction(ws, snap, [], pg.owner);
    expect(await get(again)).toMatchObject({
      charged_amount: -42.5,
      description: "Coffee",
      category_id: expense,
      date: "2026-11-10",
    });
  });
  it("keeps the real charge and derives the personal part from a business share", async () => {
    const { ws, expense, bankId, get } = await fixture();
    const id = await createManualTransaction(
      ws,
      { ...base, categoryId: expense, businessSharePct: 40 },
      [],
      pg.owner,
    );
    expect(await get(id)).toMatchObject({
      charged_amount: -42.5,
      business_share_pct: 40,
      personal_amount: -25.5,
    });
    // A bank row keeps its amount; the user only tags the business part.
    await updateTransactionFields(ws, bankId, { businessSharePct: 50 }, [], pg.owner);
    expect(await get(bankId)).toMatchObject({
      charged_amount: -100,
      business_share_pct: 50,
      personal_amount: -50,
    });
    await updateTransactionFields(ws, bankId, { businessSharePct: 0 }, [], pg.owner);
    expect(await get(bankId)).toMatchObject({ personal_amount: -100 });
  });
  it("rejects a business share that is not a whole percent in range", async () => {
    const { ws, bankId, get } = await fixture();
    for (const businessSharePct of [-1, 101, 12.5, "20", null])
      await expect(
        updateTransactionFields(ws, bankId, { businessSharePct }, [], pg.owner),
        String(businessSharePct),
      ).rejects.toThrow(/business/);
    expect(await get(bankId)).toMatchObject({ business_share_pct: 0 });
  });
});
