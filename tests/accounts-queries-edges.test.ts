import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: the account registry is the identity layer import and sync both resolve through. These
// cases cover the normalization helpers, every lookup path, fuzzy/ambiguous resolution, merges
// and the linked/unlinked balance upserts.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-accounts-queries-"));

let db: Database.Database;
let a: typeof import("@/server/db/queries/accounts");
let ws = 0;
let other = 0;
let quiet = 0;
let bankId = 0;
let manualId = 0;
let seq = 0;

function insertTransaction(workspaceId: number, accountId: number): number {
  const run = db
    .prepare(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES (?, 'manual', '2026-01-01', 'completed', '2026-01-01')`,
    )
    .run(workspaceId).lastInsertRowid;
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, account_id)
         VALUES (?, '1000', '2026-01-01', '2026-01-01', -10, 'ILS', -10, 'ILS', 'Merge row',
                 'normal', 'completed', 'manual', ?, ?, 'expense', ?)`,
      )
      .run(workspaceId, run, `accounts-${seq++}`, accountId).lastInsertRowid,
  );
}

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  a = await import("@/server/db/queries/accounts");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Accounts").id;
  other = createWorkspace("Other accounts").id;
  quiet = createWorkspace("Quiet accounts").id;

  bankId = a.createAccountResult(ws, {
    provider: "leumi",
    kind: "bank",
    number: "1001",
    label: "Checking",
    currency: "ils",
  }).account.id;
  manualId = a.createAccountResult(ws, {
    provider: "cash",
    kind: "other",
    number: "cash-1",
    label: "Cash wallet",
    isManual: true,
  }).account.id;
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
  it("returns nothing for a workspace with no accounts", () => {
    expect(a.listAccounts(quiet)).toEqual([]);
    expect(a.listAccounts(other)).toEqual([]);
    expect(a.getAccount(quiet, bankId)).toBeNull();
  });

  it("creates with defaults, reuses a repeated account and records aliases", () => {
    const first = a.createAccountResult(ws, {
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

    const again = a.createAccountResult(ws, {
      provider: "discount",
      kind: "bank",
      number: "7001",
      label: "Discount renamed",
      currency: "ILS",
    });
    expect(again.created).toBe(false);
    expect(again.account.id).toBe(first.account.id);
    expect(a.getAccountByAlias(ws, "Discount renamed")?.id).toBe(first.account.id);
    expect(a.getAccountByAlias(ws, "Discount")?.id).toBe(first.account.id);

    const defaults = a.createAccountResult(ws, { label: "Default account" });
    expect(defaults.account).toMatchObject({
      provider: "file",
      kind: "other",
      number: "default-account",
      currency: "ILS",
    });

    const blank = a.createAccountResult(ws, { provider: "  ", label: "  ", number: "" });
    expect(blank.account).toMatchObject({
      provider: "file",
      kind: "other",
      label: "חשבון",
      number: "חשבון",
      currency: "ILS",
    });
  });

  it("finds accounts by id, number, alias and label without leaking workspaces", () => {
    expect(a.getAccount(ws, bankId)).toMatchObject({ id: bankId, label: "Checking" });
    expect(a.getAccount(ws, 999_999)).toBeNull();
    expect(a.getAccount(other, bankId)).toBeNull();

    expect(a.getAccountByNumber(ws, "leumi", "1001")?.id).toBe(bankId);
    expect(a.getAccountByNumber(ws, "leumi", "1001", " ils ")?.id).toBe(bankId);
    expect(a.getAccountByNumber(ws, "leumi", "missing")).toBeNull();
    expect(a.getAccountByNumber(other, "leumi", "1001")).toBeNull();

    expect(a.getAccountByAlias(ws, "  CHECKING ")).toMatchObject({ id: bankId });
    expect(a.getAccountByAlias(ws, "")).toBeNull();
    expect(a.getAccountByAlias(ws, "not-there")).toBeNull();
    expect(a.getAccountByAlias(other, "Checking")).toBeNull();

    expect(a.getAccountByLabel(ws, "  checking  ")).toMatchObject({ id: bankId });
    expect(a.getAccountByLabel(ws, "   ")).toBeNull();
    expect(a.getAccountByLabel(ws, "not-there")).toBeNull();
    expect(a.getAccountByLabel(other, "Checking")).toBeNull();

    a.addAliases(ws, bankId, ["", "   ", "Salary account"]);
    expect(a.getAccountByAlias(ws, "salary account")?.id).toBe(bankId);
  });

  it("keeps two currencies apart and reports same-number accounts as ambiguous", () => {
    const ils = a.createAccountResult(ws, {
      provider: "mizrahi",
      kind: "bank",
      number: "7002",
      label: "Mizrahi ILS",
      currency: "ILS",
    }).account;
    const usd = a.createAccountResult(ws, {
      provider: "mizrahi",
      kind: "bank",
      number: "7002",
      label: "Mizrahi USD",
      currency: "usd",
    }).account;

    expect(a.getAccountByNumber(ws, "mizrahi", "7002")).toBeNull();
    expect(a.getAccountByNumber(ws, "mizrahi", "7002", "usd")?.id).toBe(usd.id);
    expect(a.getAccountByNumber(ws, "mizrahi", "7002", "ILS")?.id).toBe(ils.id);
  });

  it("hides archived accounts unless asked, and orders by kind then label", () => {
    const archived = a.createAccountResult(ws, {
      provider: "leumi",
      kind: "bank",
      number: "9999",
      label: "Archived checking",
    }).account;
    db.prepare("UPDATE accounts SET archived = 1 WHERE id = ?").run(archived.id);

    expect(a.listAccounts(ws).some((row) => row.id === archived.id)).toBe(false);
    expect(
      a.listAccounts(ws, { includeArchived: true }).some((row) => row.id === archived.id),
    ).toBe(true);

    const active = a.listAccounts(ws);
    const keys = active.map((row) => `${row.kind}:${row.label}`);
    expect([...keys].sort()).toEqual(keys);
  });
});

describe("account resolution", () => {
  it("resolves an explicit id and rejects a missing one", () => {
    expect(a.resolveAccount(ws, { id: bankId })).toMatchObject({
      account: { id: bankId },
      created: false,
      ambiguous: false,
    });
    expect(a.resolveAccount(ws, { id: 999_999 })).toBeNull();
    expect(a.resolveAccount(other, { id: bankId })).toBeNull();
  });

  it("uses a cross-provider number hint and flags when several kinds remain", () => {
    const leumi = a.createAccountResult(ws, {
      provider: "leumi",
      kind: "bank",
      number: "7100",
      label: "Cross bank",
    }).account;
    const max = a.createAccountResult(ws, {
      provider: "max",
      kind: "card",
      number: "7100",
      label: "Cross card",
    }).account;

    expect(a.resolveAccount(ws, { number: "7100" })).toMatchObject({
      ambiguous: true,
      account: { id: leumi.id },
    });
    expect(a.resolveAccount(ws, { number: "7100", kind: "card" })).toMatchObject({
      ambiguous: false,
      account: { id: max.id },
    });
    expect(a.resolveAccount(ws, { number: "7100", kind: "other" })).toMatchObject({
      ambiguous: true,
    });
    expect(a.resolveAccount(ws, { number: "7100", kind: "bank" })).toMatchObject({
      account: { id: leumi.id },
      ambiguous: false,
    });
  });

  it("falls back to an alias for a number and respects its currency", () => {
    const account = a.createAccountResult(ws, {
      provider: "hapoalim",
      kind: "bank",
      number: "7200",
      label: "Alias target",
      currency: "ILS",
    }).account;
    a.addAliases(ws, account.id, ["Alias Only"]);

    expect(
      a.resolveAccount(ws, { provider: "file", number: "Alias Only", create: false }),
    ).toMatchObject({ account: { id: account.id }, ambiguous: false });
    expect(
      a.resolveAccount(ws, {
        provider: "file",
        number: "Alias Only",
        currency: "USD",
        create: false,
      }),
    ).toBeNull();
  });

  it("fuzzy-matches a label and never silently merges it", () => {
    const account = a.createAccountResult(ws, {
      provider: "file",
      kind: "bank",
      number: "fuzzy-2",
      label: "Fuzzy Account Name",
    }).account;
    expect(
      a.resolveAccount(ws, { provider: "file", label: "Fuzzy Account", create: false }),
    ).toMatchObject({
      account: { id: account.id },
      ambiguous: true,
      candidates: [expect.objectContaining({ id: account.id })],
    });
    expect(
      a.resolveAccount(ws, { provider: "file", label: "Totally Unknown", create: false }),
    ).toBeNull();
  });

  it("creates the resolved account when asked and reuses it afterwards", () => {
    const created = a.resolveAccount(ws, {
      provider: "hapoalim",
      number: "7300",
      label: "Created account",
      create: true,
    })!;
    expect(created).toMatchObject({ created: true, ambiguous: false });
    expect(created.account).toMatchObject({
      provider: "hapoalim",
      number: "7300",
      label: "Created account",
    });

    const again = a.resolveAccount(ws, {
      provider: "hapoalim",
      number: "7300",
      label: "Created account",
      create: true,
    })!;
    expect(again).toMatchObject({ created: false, account: { id: created.account.id } });
  });
});

describe("account merge", () => {
  it("merges aliases, transactions and a balance into the target", () => {
    const source = a.createAccountResult(ws, {
      provider: "leumi",
      kind: "bank",
      number: "7400",
      label: "Merge source",
    }).account;
    const target = a.createAccountResult(ws, {
      provider: "leumi",
      kind: "bank",
      number: "7401",
      label: "Merge target",
    }).account;
    const transactionId = insertTransaction(ws, source.id);
    a.upsertAccountBalance({
      workspaceId: ws,
      accountId: source.id,
      provider: source.provider,
      accountNumber: source.number,
      balance: 321,
      source: "manual",
      asOf: "2026-01-01",
    });

    expect(a.mergeAccounts(ws, source.id, target.id)).toEqual({ ok: true, moved: 1 });
    expect(a.getAccount(ws, source.id)).toBeNull();
    expect(
      db
        .prepare("SELECT account_id AS accountId FROM transactions WHERE id = ?")
        .get(transactionId),
    ).toEqual({ accountId: target.id });
    expect(a.getAccountBalance(ws, target.id)?.balance).toBe(321);
    expect(a.getAccountByAlias(ws, "Merge source")?.id).toBe(target.id);
  });

  it("refuses the same account, missing rows and a currency mismatch", () => {
    const ils = a.createAccountResult(ws, {
      provider: "leumi",
      kind: "bank",
      number: "7500",
      label: "Merge ILS",
      currency: "ILS",
    }).account;
    const usd = a.createAccountResult(ws, {
      provider: "leumi",
      kind: "bank",
      number: "7500",
      label: "Merge USD",
      currency: "USD",
    }).account;

    expect(a.mergeAccounts(ws, ils.id, ils.id)).toEqual({ ok: false, reason: "same-account" });
    expect(a.mergeAccounts(ws, ils.id, 999_999)).toEqual({ ok: false, reason: "not-found" });
    expect(a.mergeAccounts(ws, 999_999, ils.id)).toEqual({ ok: false, reason: "not-found" });
    expect(a.mergeAccounts(ws, ils.id, usd.id)).toEqual({ ok: false, reason: "kind-mismatch" });
  });
});

describe("account balances", () => {
  it("adds a linked balance, ignores older or same-day writes, and replaces a newer one", () => {
    const account = a.createAccountResult(ws, {
      provider: "discount",
      kind: "bank",
      number: "7600",
      label: "Balance account",
    }).account;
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

    expect(a.getAccountBalance(ws, account.id)).toBeNull();
    write(100, "2026-01-01", "manual");
    expect(a.getAccountBalance(ws, account.id)).toMatchObject({
      balance: 100,
      source: "manual",
      asOf: "2026-01-01",
    });
    write(50, "2025-12-01", "file");
    expect(a.getAccountBalance(ws, account.id)?.balance).toBe(100);
    write(75, "2026-01-01", "sync");
    expect(a.getAccountBalance(ws, account.id)).toMatchObject({ balance: 100, source: "manual" });
    write(200, "2026-02-01", "sync");
    expect(a.getAccountBalance(ws, account.id)).toMatchObject({ balance: 200, source: "sync" });

    expect(a.getAccountBalance(other, account.id)).toBeNull();
    expect(a.getAccountBalance(ws, 999_999)).toBeNull();
  });

  it("keeps a legacy unlinked balance in step without an account row", () => {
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

    write(100, "2026-01-01");
    write(50, "2025-12-01");
    expect(
      db
        .prepare(
          `SELECT balance, account_id AS accountId FROM account_balances
           WHERE workspace_id = ? AND provider = 'file' AND account_number = 'legacy-7620'`,
        )
        .get(ws),
    ).toEqual({ balance: 100, accountId: null });
    write(120, "2026-02-01");
    expect(
      db
        .prepare(
          `SELECT balance FROM account_balances
           WHERE workspace_id = ? AND provider = 'file' AND account_number = 'legacy-7620'`,
        )
        .get(ws),
    ).toEqual({ balance: 120 });
  });

  it("marks an account synced only in its own workspace", () => {
    expect(a.getAccount(ws, manualId)?.isManual).toBe(1);
    a.markAccountSynced(other, manualId);
    expect(a.getAccount(ws, manualId)?.isManual).toBe(1);
    a.markAccountSynced(ws, manualId);
    expect(a.getAccount(ws, manualId)?.isManual).toBe(0);
  });
});
