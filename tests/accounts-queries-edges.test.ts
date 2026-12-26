import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
let a: typeof import("@/server/db/queries/accounts");
let ws = 0;
let other = 0;
let quiet = 0;
let bankId = 0;
let manualId = 0;
let seq = 0;

async function createWorkspace(name: string): Promise<number> {
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id`,
    [name, name.toLowerCase().replace(/[^a-z0-9]+/g, "-")],
  );
  return Number(row!.id);
}

async function insertTransaction(workspaceId: number, accountId: number): Promise<number> {
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'manual', '2026-01-01', 'completed', '2026-01-01') RETURNING id::text AS id`,
    [workspaceId],
  );
  const txn = await testDb.owner.get<{ id: string }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, account_id)
     VALUES ($1, '1000', '2026-01-01', '2026-01-01', -10, 'ILS', -10, 'ILS', 'Merge row',
             'normal', 'completed', 'manual', $2, $3, 'expense', $4)
     RETURNING id::text AS id`,
    [workspaceId, run!.id, `accounts-${seq++}`, accountId],
  );
  return Number(txn!.id);
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_accounts_queries");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  a = await import("@/server/db/queries/accounts");
  ws = await createWorkspace("Accounts");
  other = await createWorkspace("Other accounts");
  quiet = await createWorkspace("Quiet accounts");

  bankId = (
    await a.createAccountResult(ws, {
      provider: "leumi",
      kind: "bank",
      number: "1001",
      label: "Checking",
      currency: "ils",
    })
  ).account.id;
  manualId = (
    await a.createAccountResult(ws, {
      provider: "cash",
      kind: "other",
      number: "cash-1",
      label: "Cash wallet",
      isManual: true,
    })
  ).account.id;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("account identity helpers", () => {
  it("classifies providers into bank, card and other", () => {
    for (const provider of ["isracard", "cal", "max", "amex", "beyahadBishvilha", "behatsdaa"]) {
      expect(a.accountKindForProvider(provider)).toBe("card");
    }
    for (const provider of ["cash", "manual", "file"]) {
      expect(a.accountKindForProvider(provider)).toBe("other");
    }
    expect(a.accountKindForProvider("leumi")).toBe("bank");
    expect(a.accountKindForProvider("hapoalim")).toBe("bank");
  });

  it("normalizes invisible marks, punctuation and case", () => {
    expect(a.normalizeAccountAlias("\u200e  My  Account (123)*: 'x' ")).toBe("my account 123 x");
    expect(a.normalizeAccountAlias("My-Account")).toBe("my-account");
    expect(a.normalizeAccountAlias("   ")).toBe("");
  });

  it("slugs readable names and falls back to a stable token", () => {
    expect(a.slugifyAccount("My Account 123")).toBe("my-account-123");
    expect(a.slugifyAccount("חשבון ראשי")).toBe("חשבון-ראשי");
    expect(a.slugifyAccount("***")).toBe("account");
  });
});

describe("account reads and workspace scope", () => {
  it("returns nothing for a workspace with no accounts", async () => {
    expect(await a.listAccounts(quiet)).toEqual([]);
    expect(await a.listAccounts(other)).toEqual([]);
    expect(await a.getAccount(quiet, bankId)).toBeNull();
  });

  it("creates with defaults, reuses a repeated account and records aliases", async () => {
    const first = await a.createAccountResult(ws, {
      provider: "discount",
      kind: "bank",
      number: "7001",
      label: "Discount",
      currency: " ils ",
    });
    expect(first.created).toBe(true);
    expect(first.account).toMatchObject({
      provider: "discount",
      kind: "bank",
      number: "7001",
      label: "Discount",
      currency: "ILS",
    });

    const again = await a.createAccountResult(ws, {
      provider: "discount",
      kind: "bank",
      number: "7001",
      label: "Discount renamed",
      currency: "ILS",
    });
    expect(again.created).toBe(false);
    expect(again.account.id).toBe(first.account.id);
    expect((await a.getAccountByAlias(ws, "Discount renamed"))?.id).toBe(first.account.id);
    expect((await a.getAccountByAlias(ws, "Discount"))?.id).toBe(first.account.id);

    const defaults = await a.createAccountResult(ws, { label: "Default account" });
    expect(defaults.account).toMatchObject({
      provider: "file",
      kind: "other",
      number: "default-account",
      currency: "ILS",
    });

    const blank = await a.createAccountResult(ws, { provider: "  ", label: "  ", number: "" });
    expect(blank.account).toMatchObject({
      provider: "file",
      kind: "other",
      label: "חשבון",
      number: "חשבון",
      currency: "ILS",
    });
  });

  it("finds accounts by id, number, alias and label without leaking workspaces", async () => {
    expect(await a.getAccount(ws, bankId)).toMatchObject({ id: bankId, label: "Checking" });
    expect(await a.getAccount(ws, 999_999)).toBeNull();
    expect(await a.getAccount(other, bankId)).toBeNull();

    expect((await a.getAccountByNumber(ws, "leumi", "1001"))?.id).toBe(bankId);
    expect((await a.getAccountByNumber(ws, "leumi", "1001", " ils "))?.id).toBe(bankId);
    expect(await a.getAccountByNumber(ws, "leumi", "missing")).toBeNull();
    expect(await a.getAccountByNumber(other, "leumi", "1001")).toBeNull();

    expect(await a.getAccountByAlias(ws, "  CHECKING ")).toMatchObject({ id: bankId });
    expect(await a.getAccountByAlias(ws, "")).toBeNull();
    expect(await a.getAccountByAlias(ws, "not-there")).toBeNull();
    expect(await a.getAccountByAlias(other, "Checking")).toBeNull();

    expect(await a.getAccountByLabel(ws, "  checking  ")).toMatchObject({ id: bankId });
    expect(await a.getAccountByLabel(ws, "   ")).toBeNull();
    expect(await a.getAccountByLabel(ws, "not-there")).toBeNull();
    expect(await a.getAccountByLabel(other, "Checking")).toBeNull();

    await a.addAliases(ws, bankId, ["", "   ", "Salary account"]);
    expect((await a.getAccountByAlias(ws, "salary account"))?.id).toBe(bankId);
  });

  it("keeps two currencies apart and reports same-number accounts as ambiguous", async () => {
    const ils = (
      await a.createAccountResult(ws, {
        provider: "mizrahi",
        kind: "bank",
        number: "7002",
        label: "Mizrahi ILS",
        currency: "ILS",
      })
    ).account;
    const usd = (
      await a.createAccountResult(ws, {
        provider: "mizrahi",
        kind: "bank",
        number: "7002",
        label: "Mizrahi USD",
        currency: "usd",
      })
    ).account;

    expect(await a.getAccountByNumber(ws, "mizrahi", "7002")).toBeNull();
    expect((await a.getAccountByNumber(ws, "mizrahi", "7002", "usd"))?.id).toBe(usd.id);
    expect((await a.getAccountByNumber(ws, "mizrahi", "7002", "ILS"))?.id).toBe(ils.id);
  });

  it("hides archived accounts unless asked, and orders by kind then label", async () => {
    const archived = (
      await a.createAccountResult(ws, {
        provider: "leumi",
        kind: "bank",
        number: "9999",
        label: "Archived checking",
      })
    ).account;
    await testDb.owner.query("UPDATE accounts SET archived = true WHERE id = $1", [archived.id]);

    expect((await a.listAccounts(ws)).some((row) => row.id === archived.id)).toBe(false);
    expect(
      (await a.listAccounts(ws, { includeArchived: true })).some((row) => row.id === archived.id),
    ).toBe(true);

    const active = await a.listAccounts(ws);
    const keys = active.map((row) => `${row.kind}:${row.label}`);
    expect([...keys].sort()).toEqual(keys);
  });
});

describe("account resolution", () => {
  it("resolves an explicit id and rejects a missing one", async () => {
    expect(await a.resolveAccount(ws, { id: bankId })).toMatchObject({
      account: { id: bankId },
      created: false,
      ambiguous: false,
    });
    expect(await a.resolveAccount(ws, { id: 999_999 })).toBeNull();
    expect(await a.resolveAccount(other, { id: bankId })).toBeNull();
  });

  it("uses a cross-provider number hint and flags when several kinds remain", async () => {
    const leumi = (
      await a.createAccountResult(ws, {
        provider: "leumi",
        kind: "bank",
        number: "7100",
        label: "Cross bank",
      })
    ).account;
    const max = (
      await a.createAccountResult(ws, {
        provider: "max",
        kind: "card",
        number: "7100",
        label: "Cross card",
      })
    ).account;

    expect(await a.resolveAccount(ws, { number: "7100" })).toMatchObject({
      ambiguous: true,
      account: { id: leumi.id },
    });
    expect(await a.resolveAccount(ws, { number: "7100", kind: "card" })).toMatchObject({
      ambiguous: false,
      account: { id: max.id },
    });
    expect(await a.resolveAccount(ws, { number: "7100", kind: "other" })).toMatchObject({
      ambiguous: true,
    });
    expect(await a.resolveAccount(ws, { number: "7100", kind: "bank" })).toMatchObject({
      account: { id: leumi.id },
      ambiguous: false,
    });
  });

  it("falls back to an alias for a number and respects its currency", async () => {
    const account = (
      await a.createAccountResult(ws, {
        provider: "hapoalim",
        kind: "bank",
        number: "7200",
        label: "Alias target",
        currency: "ILS",
      })
    ).account;
    await a.addAliases(ws, account.id, ["Alias Only"]);

    expect(
      await a.resolveAccount(ws, { provider: "file", number: "Alias Only", create: false }),
    ).toMatchObject({ account: { id: account.id }, ambiguous: false });
    expect(
      await a.resolveAccount(ws, {
        provider: "file",
        number: "Alias Only",
        currency: "USD",
        create: false,
      }),
    ).toBeNull();
  });

  it("fuzzy-matches a label and never silently merges it", async () => {
    const account = (
      await a.createAccountResult(ws, {
        provider: "file",
        kind: "bank",
        number: "fuzzy-2",
        label: "Fuzzy Account Name",
      })
    ).account;
    expect(
      await a.resolveAccount(ws, { provider: "file", label: "Fuzzy Account", create: false }),
    ).toMatchObject({
      account: { id: account.id },
      ambiguous: true,
      candidates: [expect.objectContaining({ id: account.id })],
    });
    expect(
      await a.resolveAccount(ws, { provider: "file", label: "Totally Unknown", create: false }),
    ).toBeNull();
  });

  it("creates the resolved account when asked and reuses it afterwards", async () => {
    const created = (await a.resolveAccount(ws, {
      provider: "hapoalim",
      number: "7300",
      label: "Created account",
      create: true,
    }))!;
    expect(created).toMatchObject({ created: true, ambiguous: false });
    expect(created.account).toMatchObject({
      provider: "hapoalim",
      number: "7300",
      label: "Created account",
    });

    const again = (await a.resolveAccount(ws, {
      provider: "hapoalim",
      number: "7300",
      label: "Created account",
      create: true,
    }))!;
    expect(again).toMatchObject({ created: false, account: { id: created.account.id } });
  });
});

describe("account merge", () => {
  it("merges aliases, transactions and a balance into the target", async () => {
    const source = (
      await a.createAccountResult(ws, {
        provider: "leumi",
        kind: "bank",
        number: "7400",
        label: "Merge source",
      })
    ).account;
    const target = (
      await a.createAccountResult(ws, {
        provider: "leumi",
        kind: "bank",
        number: "7401",
        label: "Merge target",
      })
    ).account;
    const transactionId = await insertTransaction(ws, source.id);
    await a.upsertAccountBalance({
      workspaceId: ws,
      accountId: source.id,
      provider: source.provider,
      accountNumber: source.number,
      balance: 321,
      source: "manual",
      asOf: "2026-01-01",
    });

    expect(await a.mergeAccounts(ws, source.id, target.id)).toEqual({ ok: true, moved: 1 });
    expect(await a.getAccount(ws, source.id)).toBeNull();
    expect(
      await testDb.owner.get<{ accountId: string }>(
        'SELECT account_id::text AS "accountId" FROM transactions WHERE id = $1',
        [transactionId],
      ),
    ).toEqual({ accountId: String(target.id) });
    expect((await a.getAccountBalance(ws, target.id))?.balance).toBe(321);
    expect((await a.getAccountByAlias(ws, "Merge source"))?.id).toBe(target.id);
  });

  it("refuses the same account, missing rows and a currency mismatch", async () => {
    const ils = (
      await a.createAccountResult(ws, {
        provider: "leumi",
        kind: "bank",
        number: "7500",
        label: "Merge ILS",
        currency: "ILS",
      })
    ).account;
    const usd = (
      await a.createAccountResult(ws, {
        provider: "leumi",
        kind: "bank",
        number: "7500",
        label: "Merge USD",
        currency: "USD",
      })
    ).account;

    expect(await a.mergeAccounts(ws, ils.id, ils.id)).toEqual({
      ok: false,
      reason: "same-account",
    });
    expect(await a.mergeAccounts(ws, ils.id, 999_999)).toEqual({ ok: false, reason: "not-found" });
    expect(await a.mergeAccounts(ws, 999_999, ils.id)).toEqual({ ok: false, reason: "not-found" });
    expect(await a.mergeAccounts(ws, ils.id, usd.id)).toEqual({
      ok: false,
      reason: "kind-mismatch",
    });
  });
});

describe("account balances", () => {
  it("adds a linked balance, ignores older or same-day writes, and replaces a newer one", async () => {
    const account = (
      await a.createAccountResult(ws, {
        provider: "discount",
        kind: "bank",
        number: "7600",
        label: "Balance account",
      })
    ).account;
    const write = (balance: number, asOf: string, source: "manual" | "sync" | "file") =>
      a.upsertAccountBalance({
        workspaceId: ws,
        accountId: account.id,
        provider: account.provider,
        accountNumber: account.number,
        balance,
        source,
        asOf,
      });

    expect(await a.getAccountBalance(ws, account.id)).toBeNull();
    await write(100, "2026-01-01", "manual");
    expect(await a.getAccountBalance(ws, account.id)).toMatchObject({
      balance: 100,
      source: "manual",
      asOf: "2026-01-01",
    });
    await write(50, "2025-12-01", "file");
    expect((await a.getAccountBalance(ws, account.id))?.balance).toBe(100);
    await write(75, "2026-01-01", "sync");
    expect(await a.getAccountBalance(ws, account.id)).toMatchObject({
      balance: 100,
      source: "manual",
    });
    await write(200, "2026-02-01", "sync");
    expect(await a.getAccountBalance(ws, account.id)).toMatchObject({
      balance: 200,
      source: "sync",
    });

    expect(await a.getAccountBalance(other, account.id)).toBeNull();
    expect(await a.getAccountBalance(ws, 999_999)).toBeNull();
  });

  it("keeps a legacy unlinked balance in step without an account row", async () => {
    const write = (balance: number, asOf: string) =>
      a.upsertAccountBalance({
        workspaceId: ws,
        accountId: null,
        provider: "file",
        accountNumber: "legacy-7620",
        balance,
        source: "manual",
        asOf,
      });

    await write(100, "2026-01-01");
    await write(50, "2025-12-01");
    expect(
      await testDb.owner.get(
        `SELECT balance::float8 AS balance, account_id::text AS "accountId" FROM account_balances
         WHERE workspace_id = $1 AND provider = 'file' AND account_number = 'legacy-7620'`,
        [ws],
      ),
    ).toEqual({ balance: 100, accountId: null });
    await write(120, "2026-02-01");
    expect(
      await testDb.owner.get(
        `SELECT balance::float8 AS balance FROM account_balances
         WHERE workspace_id = $1 AND provider = 'file' AND account_number = 'legacy-7620'`,
        [ws],
      ),
    ).toEqual({ balance: 120 });
  });

  it("marks an account synced only in its own workspace", async () => {
    expect((await a.getAccount(ws, manualId))?.isManual).toBe(true);
    await a.markAccountSynced(other, manualId);
    expect((await a.getAccount(ws, manualId))?.isManual).toBe(true);
    await a.markAccountSynced(ws, manualId);
    expect((await a.getAccount(ws, manualId))?.isManual).toBe(false);
  });
});
