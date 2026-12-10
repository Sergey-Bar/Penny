import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace } from "@/server/db/queries/workspaces";
import { createManualTransaction } from "@/server/db/queries/manual-transactions";
import { queryTransactions } from "@/server/db/queries/transactions";
import {
  accountPrivacy,
  listAccountShares,
  memberIdForUser,
  setAccountShare,
} from "@/server/db/queries/account-shares";

let workspaceId = 1;
const accounts: number[] = [];

function seedAccount(number: string): number {
  holder.db
    .prepare(
      "INSERT INTO accounts (workspace_id, provider, kind, number, label, currency) VALUES (?, 'hapoalim', 'bank', ?, ?, 'ILS')",
    )
    .run(workspaceId, number, `Account ${number}`);
  return Number(
    (holder.db.prepare("SELECT id FROM accounts ORDER BY id DESC LIMIT 1").get() as { id: number })
      .id,
  );
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  workspaceId = createWorkspace("Shares test").id;
  accounts.push(seedAccount("111"), seedAccount("222"), seedAccount("333"));
});

afterEach(() => {
  accounts.length = 0;
  holder.db.close();
});

describe("per-account sharing", () => {
  it("stores a visibility and returns the account number for a private or totals-only account", () => {
    setAccountShare(workspaceId, accounts[0], "private", "dana");
    setAccountShare(workspaceId, accounts[1], "totals", "dana");
    expect(listAccountShares(workspaceId)).toHaveLength(2);
    expect(accountPrivacy(workspaceId, "dan", false)).toEqual({
      hidden: ["111"],
      totalsOnly: ["222"],
    });
  });

  it("shows an owner their own private account and an admin everything", () => {
    setAccountShare(workspaceId, accounts[0], "private", "dana");
    expect(accountPrivacy(workspaceId, "dana", false)).toEqual({ hidden: [], totalsOnly: [] });
    expect(accountPrivacy(workspaceId, "dan", true)).toEqual({ hidden: [], totalsOnly: [] });
  });

  it("defaults to shared when no row exists and updates in place", () => {
    expect(accountPrivacy(workspaceId, "dan", false)).toEqual({ hidden: [], totalsOnly: [] });
    setAccountShare(workspaceId, accounts[2], "private", "dan");
    expect(accountPrivacy(workspaceId, "dana", false).hidden).toEqual(["333"]);
    const updated = setAccountShare(workspaceId, accounts[2], "shared", "dan");
    expect(updated.visibility).toBe("shared");
    expect(listAccountShares(workspaceId)).toHaveLength(1);
  });

  it("links an app user to a household member", () => {
    holder.db
      .prepare("INSERT INTO app_users (name, username, password_hash) VALUES ('Dana', 'dana', 'x')")
      .run();
    const userId = Number(
      (
        holder.db.prepare("SELECT id FROM app_users ORDER BY id DESC LIMIT 1").get() as {
          id: number;
        }
      ).id,
    );
    holder.db
      .prepare(
        "INSERT INTO workspace_member_links (user_id, workspace_id, member_id) VALUES (?, ?, 'dana')",
      )
      .run(userId, workspaceId);
    expect(memberIdForUser(userId, workspaceId)).toBe("dana");
    expect(memberIdForUser(9999, workspaceId)).toBeNull();
  });
});

describe("row filtering", () => {
  it("removes a viewer's hidden account from the transaction query", () => {
    createManualTransaction(
      holder.db,
      workspaceId,
      {
        kind: "expense",
        date: "2026-12-01",
        amount: 25,
        description: "Private lunch",
        account: "cash",
      },
      [],
    );
    const all = queryTransactions(workspaceId, { limit: 10 });
    expect(all.total).toBe(1);
    const hidden = queryTransactions(workspaceId, { limit: 10, excludeAccountNumbers: ["cash"] });
    expect(hidden.total).toBe(0);
    expect(hidden.transactions).toEqual([]);
  });
});
