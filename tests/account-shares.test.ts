import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAccount, createManualTransaction, listTransactions } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import {
  accountPrivacy,
  listAccountShares,
  memberIdForUser,
  setAccountShare,
} from "@/server/db/queries/account-shares";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
const workspaceId = 1;
const accounts: number[] = [];

beforeAll(async () => {
  testDb = await createTestDatabase("penny_account_shares");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Shares test', 'shares-test')",
    [workspaceId],
  );
  for (const number of ["111", "222", "333"]) {
    const account = await createAccount(testDb.owner, String(workspaceId), {
      label: `Account ${number}`,
      kind: "bank",
      currency: "ILS",
      number,
    });
    accounts.push(account.id);
  }
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM account_shares WHERE workspace_id = $1", [
    String(workspaceId),
  ]);
  await testDb.owner.query("DELETE FROM transactions WHERE workspace_id = $1", [
    String(workspaceId),
  ]);
  await testDb.owner.query("DELETE FROM workspace_member_links WHERE workspace_id = $1", [
    String(workspaceId),
  ]);
  await testDb.owner.query("DELETE FROM app_users");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("per-account sharing", () => {
  it("stores a visibility and returns the account number for a private or totals-only account", async () => {
    await setAccountShare(workspaceId, accounts[0], "private", "dana");
    await setAccountShare(workspaceId, accounts[1], "totals", "dana");
    expect(await listAccountShares(workspaceId)).toHaveLength(2);
    expect(await accountPrivacy(workspaceId, "dan", false)).toEqual({
      hidden: ["111"],
      totalsOnly: ["222"],
    });
  });

  it("shows an owner their own private account and an admin everything", async () => {
    await setAccountShare(workspaceId, accounts[0], "private", "dana");
    expect(await accountPrivacy(workspaceId, "dana", false)).toEqual({
      hidden: [],
      totalsOnly: [],
    });
    expect(await accountPrivacy(workspaceId, "dan", true)).toEqual({
      hidden: [],
      totalsOnly: [],
    });
  });

  it("defaults to shared when no row exists and updates in place", async () => {
    expect(await accountPrivacy(workspaceId, "dan", false)).toEqual({
      hidden: [],
      totalsOnly: [],
    });
    await setAccountShare(workspaceId, accounts[2], "private", "dan");
    expect((await accountPrivacy(workspaceId, "dana", false)).hidden).toEqual(["333"]);
    const updated = await setAccountShare(workspaceId, accounts[2], "shared", "dan");
    expect(updated.visibility).toBe("shared");
    expect(await listAccountShares(workspaceId)).toHaveLength(1);
  });

  it("links an app user to a household member", async () => {
    const user = await testDb.owner.get<{ id: string }>(
      `INSERT INTO app_users (name, username, password_hash)
       VALUES ('Dana', 'dana', 'x') RETURNING id::text AS id`,
    );
    const userId = Number(user!.id);
    await testDb.owner.query(
      "INSERT INTO workspace_member_links (user_id, workspace_id, member_id) VALUES ($1, $2, 'dana')",
      [userId, workspaceId],
    );
    expect(await memberIdForUser(userId, workspaceId)).toBe("dana");
    expect(await memberIdForUser(9999, workspaceId)).toBeNull();
  });
});

describe("row filtering", () => {
  it("removes a viewer's hidden account from the transaction query", async () => {
    await createManualTransaction(testDb.owner, String(workspaceId), {
      accountNumber: "111",
      date: "2026-12-01",
      description: "Private lunch",
      amount: "25",
      kind: "expense",
    });
    const all = await listTransactions(testDb.owner, String(workspaceId), { limit: 10 });
    expect(all.total).toBe(1);
    const hidden = await listTransactions(testDb.owner, String(workspaceId), {
      limit: 10,
      excludeAccountNumbers: ["111"],
    });
    expect(hidden.total).toBe(0);
    expect(hidden.transactions).toEqual([]);
  });
});
