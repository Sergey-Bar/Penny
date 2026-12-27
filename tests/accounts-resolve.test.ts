import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import type * as Accounts from "@/server/db/queries/accounts";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let accounts: typeof Accounts;
let testDb: TestDatabase;
let ws = 0;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_accounts_resolve");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ('Accounts', 'accounts') RETURNING id::text AS id`,
  );
  ws = Number(row!.id);
  accounts = await import("@/server/db/queries/accounts");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

async function create(provider: string, number: string, currency = "ILS") {
  return (
    await accounts.createAccountResult(ws, {
      provider,
      kind: "bank",
      number,
      label: `${provider} ${number} ${currency}`,
      currency,
    })
  ).account;
}

describe("account resolution", () => {
  it("uses provider+number exactly before any cross-provider hint", async () => {
    await create("leumi", "9001");
    const hapoalim = await create("hapoalim", "9001");
    expect(
      (await accounts.resolveAccount(ws, { provider: "hapoalim", number: "9001", kind: "bank" }))
        ?.account.id,
    ).toBe(hapoalim.id);
  });

  it("creates a provider account instead of borrowing another provider's number", async () => {
    await create("leumi", "9002");
    const resolved = await accounts.resolveAccount(ws, {
      provider: "hapoalim",
      number: "9002",
      kind: "bank",
      create: true,
    });
    expect(resolved?.created).toBe(true);
    expect(resolved?.account.provider).toBe("hapoalim");
    expect((await accounts.getAccountByNumber(ws, "leumi", "9002"))?.id).not.toBe(
      resolved?.account.id,
    );
  });

  it("flags a same-number match as ambiguous without a provider", async () => {
    await create("leumi", "9003");
    await create("mizrahi", "9003");
    const resolved = await accounts.resolveAccount(ws, { provider: "file", number: "9003" });
    expect(resolved?.ambiguous).toBe(true);
    expect(resolved?.candidates.length).toBeGreaterThan(1);
  });

  it("keeps currencies apart when resolving by number", async () => {
    await create("leumi", "9004", "ILS");
    const usd = await create("leumi", "9004", "USD");
    const resolved = await accounts.resolveAccount(ws, {
      provider: "file",
      number: "9004",
      currency: "USD",
    });
    expect(resolved?.account.id).toBe(usd.id);
    expect(resolved?.ambiguous).toBe(false);
  });

  it("flags an exact provider and number in two currencies as ambiguous", async () => {
    await create("mizrahi", "9006", "ILS");
    await create("mizrahi", "9006", "USD");
    const resolved = await accounts.resolveAccount(ws, { provider: "mizrahi", number: "9006" });
    expect(resolved?.ambiguous).toBe(true);
    expect(resolved?.candidates).toHaveLength(2);
    const explicit = await accounts.resolveAccount(ws, {
      provider: "mizrahi",
      number: "9006",
      currency: "USD",
    });
    expect(explicit?.ambiguous).toBe(false);
    expect(explicit?.account.currency).toBe("USD");
  });

  it("resolves a bank account by label within the same provider", async () => {
    const account = (
      await accounts.createAccountResult(ws, {
        provider: "hapoalim",
        kind: "bank",
        number: "123",
        label: "Household",
        currency: "ILS",
      })
    ).account;
    expect(
      (
        await accounts.resolveAccount(ws, {
          provider: "hapoalim",
          label: "Household",
          create: true,
        })
      )?.account.id,
    ).toBe(account.id);
    expect(
      (
        await accounts.resolveAccount(ws, {
          provider: "hapoalim",
          label: "Household",
          create: false,
        })
      )?.account.id,
    ).toBe(account.id);
    expect(
      await accounts.resolveAccount(ws, { provider: "leumi", label: "Household", create: false }),
    ).toBeNull();
  });

  it("finds the eligible account when providers share a label", async () => {
    const leumi = (
      await accounts.createAccountResult(ws, {
        provider: "leumi",
        kind: "bank",
        number: "label-leumi",
        label: "Shared Label",
        currency: "ILS",
      })
    ).account;
    const hapoalim = (
      await accounts.createAccountResult(ws, {
        provider: "hapoalim",
        kind: "bank",
        number: "label-hapoalim",
        label: "Shared Label",
        currency: "ILS",
      })
    ).account;
    expect(
      (
        await accounts.resolveAccount(ws, {
          provider: "hapoalim",
          label: "Shared Label",
          create: false,
        })
      )?.account.id,
    ).toBe(hapoalim.id);
    expect(
      (
        await accounts.resolveAccount(ws, {
          provider: "leumi",
          label: "Shared Label",
          create: false,
        })
      )?.account.id,
    ).toBe(leumi.id);
    const cross = await accounts.resolveAccount(ws, {
      provider: "file",
      label: "Shared Label",
      create: false,
    });
    expect(cross?.ambiguous).toBe(true);
    expect(cross?.candidates.map((account) => account.id).sort()).toEqual(
      [leumi.id, hapoalim.id].sort(),
    );
  });

  it("applies the requested account kind when resolving by label", async () => {
    const bank = (
      await accounts.createAccountResult(ws, {
        provider: "file",
        kind: "bank",
        number: "label-kind-bank",
        label: "Kind Label",
        currency: "ILS",
      })
    ).account;
    const card = (
      await accounts.createAccountResult(ws, {
        provider: "file",
        kind: "card",
        number: "label-kind-card",
        label: "Kind Label",
        currency: "ILS",
      })
    ).account;
    expect(
      (
        await accounts.resolveAccount(ws, {
          provider: "file",
          kind: "card",
          label: "Kind Label",
          create: false,
        })
      )?.account.id,
    ).toBe(card.id);
    expect(
      (
        await accounts.resolveAccount(ws, {
          provider: "file",
          kind: "bank",
          label: "Kind Label",
          create: false,
        })
      )?.account.id,
    ).toBe(bank.id);
  });
});

describe("linked account balances", () => {
  it("stores a separate balance for each account identity", async () => {
    const ils = await create("discount", "7001", "ILS");
    const usd = await create("discount", "7001", "USD");
    await accounts.upsertAccountBalance({
      workspaceId: ws,
      accountId: ils.id,
      provider: ils.provider,
      accountNumber: ils.number,
      balance: 100,
      source: "manual",
      asOf: "2026-11-27",
    });
    await accounts.upsertAccountBalance({
      workspaceId: ws,
      accountId: usd.id,
      provider: usd.provider,
      accountNumber: usd.number,
      balance: 25,
      source: "manual",
      asOf: "2026-11-27",
    });
    expect((await accounts.getAccountBalance(ws, ils.id))?.balance).toBe(100);
    expect((await accounts.getAccountBalance(ws, usd.id))?.balance).toBe(25);
  });

  it("keeps a newer balance when an older import arrives from any source", async () => {
    const account = await create("discount", "7300", "ILS");
    const write = (balance: number, source: "sync" | "file" | "manual", asOf: string) =>
      accounts.upsertAccountBalance({
        workspaceId: ws,
        accountId: account.id,
        provider: account.provider,
        accountNumber: account.number,
        balance,
        source,
        asOf,
      });

    await write(200, "sync", "2026-12-01");
    await write(50, "file", "2026-11-01");
    expect(await accounts.getAccountBalance(ws, account.id)).toMatchObject({
      balance: 200,
      asOf: "2026-12-01",
    });

    // The same day keeps the more specific writer: a hand-entered balance beats the scrape.
    await write(75, "manual", "2026-12-01");
    expect(await accounts.getAccountBalance(ws, account.id)).toMatchObject({
      balance: 75,
      source: "manual",
    });
    await write(300, "file", "2026-12-02");
    expect(await accounts.getAccountBalance(ws, account.id)).toMatchObject({
      balance: 300,
      asOf: "2026-12-02",
    });
  });

  it("keeps a newer unlinked balance when an older import arrives", async () => {
    await accounts.upsertAccountBalance({
      workspaceId: ws,
      accountId: null,
      provider: "file",
      accountNumber: "7301",
      balance: 200,
      source: "manual",
      asOf: "2026-12-01",
    });
    await accounts.upsertAccountBalance({
      workspaceId: ws,
      accountId: null,
      provider: "file",
      accountNumber: "7301",
      balance: 50,
      source: "file",
      asOf: "2026-11-01",
    });
    const row = await testDb.owner.get(
      `SELECT balance::float8 AS balance, as_of::text AS "asOf" FROM account_balances
       WHERE workspace_id = $1 AND provider = 'file' AND account_number = '7301' AND account_id IS NULL`,
      [ws],
    );
    expect(row).toMatchObject({ balance: 200, asOf: "2026-12-01" });
  });
});

describe("account merge balances", () => {
  it("merges when both accounts have a linked balance", async () => {
    const source = await create("leumi", "7100", "ILS");
    const target = await create("leumi", "7101", "ILS");
    for (const [account, balance] of [
      [source, 100],
      [target, 25],
    ] as const) {
      await accounts.upsertAccountBalance({
        workspaceId: ws,
        accountId: account.id,
        provider: account.provider,
        accountNumber: account.number,
        balance,
        source: "manual",
        asOf: "2026-11-27",
      });
    }
    expect(await accounts.mergeAccounts(ws, source.id, target.id)).toMatchObject({ ok: true });
    expect((await accounts.getAccountBalance(ws, target.id))?.balance).toBe(25);
    expect(await accounts.getAccountBalance(ws, source.id)).toBeNull();
  });
});
