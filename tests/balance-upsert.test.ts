import { beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace } from "@/server/db/queries/workspaces";
import { shouldApplyBalance, upsertBalance } from "@/server/db/queries/balance-upsert";

let workspaceId = 1;

function createAccount(number: string): number {
  return Number(
    holder.db
      .prepare(
        "INSERT INTO accounts (workspace_id, provider, kind, number, label) VALUES (?, 'leumi', 'bank', ?, ?)",
      )
      .run(workspaceId, number, `Account ${number}`).lastInsertRowid,
  );
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  workspaceId = createWorkspace("Balance rule").id;
});

describe("shouldApplyBalance", () => {
  it("always writes when no balance exists", () => {
    expect(shouldApplyBalance(null, { asOf: "2026-12-01", source: "sync" })).toBe(true);
  });

  it("lets a newer as-of win", () => {
    expect(
      shouldApplyBalance(
        { asOf: "2026-11-01", source: "manual" },
        { asOf: "2026-12-01", source: "sync" },
      ),
    ).toBe(true);
    expect(
      shouldApplyBalance(
        { asOf: "2026-12-01", source: "sync" },
        { asOf: "2026-11-01", source: "manual" },
      ),
    ).toBe(false);
  });

  it("on the same day, manual beats file, file beats sync, and sync beats calculated", () => {
    const manual = { asOf: "2026-12-01", source: "manual" };
    const file = { asOf: "2026-12-01", source: "file" };
    const sync = { asOf: "2026-12-01", source: "sync" };
    const calculated = { asOf: "2026-12-01", source: "calculated" };

    expect(shouldApplyBalance(manual, file)).toBe(false);
    expect(shouldApplyBalance(file, manual)).toBe(true);
    expect(shouldApplyBalance(file, sync)).toBe(false);
    expect(shouldApplyBalance(sync, file)).toBe(true);
    expect(shouldApplyBalance(calculated, sync)).toBe(true);
  });

  it("lets a same-priority write replace the earlier one", () => {
    expect(
      shouldApplyBalance(
        { asOf: "2026-12-01", source: "sync" },
        { asOf: "2026-12-01", source: "sync" },
      ),
    ).toBe(true);
  });
});

describe("upsertBalance", () => {
  it("writes and updates a linked balance through the one rule", () => {
    const accountId = createAccount("A1");
    upsertBalance(holder.db, {
      workspaceId,
      accountId,
      provider: "leumi",
      accountNumber: "A1",
      balance: 100,
      source: "sync",
      asOf: "2026-12-01",
    });
    upsertBalance(holder.db, {
      workspaceId,
      accountId,
      provider: "leumi",
      accountNumber: "A1",
      balance: 120,
      source: "sync",
      asOf: "2026-12-01",
    });
    upsertBalance(holder.db, {
      workspaceId,
      accountId,
      provider: "leumi",
      accountNumber: "A1",
      balance: 80,
      source: "sync",
      asOf: "2026-11-01",
    });

    const row = holder.db
      .prepare("SELECT balance, as_of AS asOf FROM account_balances WHERE account_id = ?")
      .get(accountId);
    expect(row).toMatchObject({ balance: 120, asOf: "2026-12-01" });
  });

  it("keeps a same-day manual balance when a sync arrives", () => {
    const accountId = createAccount("A2");
    upsertBalance(holder.db, {
      workspaceId,
      accountId,
      provider: "leumi",
      accountNumber: "A2",
      balance: 100,
      source: "manual",
      asOf: "2026-12-01",
    });
    upsertBalance(holder.db, {
      workspaceId,
      accountId,
      provider: "leumi",
      accountNumber: "A2",
      balance: 75,
      source: "sync",
      asOf: "2026-12-01",
    });

    const row = holder.db
      .prepare("SELECT balance, source FROM account_balances WHERE account_id = ?")
      .get(accountId);
    expect(row).toMatchObject({ balance: 100, source: "manual" });
  });

  it("updates a legacy unlinked row in place", () => {
    upsertBalance(holder.db, {
      workspaceId,
      accountId: null,
      provider: "file",
      accountNumber: "legacy-1",
      balance: 10,
      source: "file",
      asOf: "2026-12-01",
    });
    upsertBalance(holder.db, {
      workspaceId,
      accountId: null,
      provider: "file",
      accountNumber: "legacy-1",
      balance: 20,
      source: "file",
      asOf: "2026-12-01",
    });

    const rows = holder.db
      .prepare(
        "SELECT balance, as_of AS asOf FROM account_balances WHERE provider = 'file' AND account_number = 'legacy-1'",
      )
      .all();
    expect(rows).toEqual([{ balance: 20, asOf: "2026-12-01" }]);
  });
});
