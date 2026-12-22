import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  countPendingInbox,
  countTransactionsNeedingReview,
  createAccount,
  createManualTransaction,
  setTransactionReviewed,
  type SqlClient,
} from "../../packages/db/src";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

describe("Today home counts", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let transactionId: number;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_home_counts");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other')");
    const account = await createAccount(client, "1", {
      label: "Main",
      kind: "bank",
      currency: "ILS",
    });
    const tx = await createManualTransaction(client, "1", {
      accountNumber: account.number,
      date: "2026-12-01",
      description: "Coffee",
      amount: "12",
      kind: "expense",
    });
    transactionId = tx.id;
  });

  afterAll(async () => {
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("counts only live transactions that need review, per workspace", async () => {
    expect(await countTransactionsNeedingReview(client, "1")).toBe(0);
    expect(await setTransactionReviewed(client, "1", transactionId, false)).toBe(true);
    expect(await countTransactionsNeedingReview(client, "1")).toBe(1);
    expect(await countTransactionsNeedingReview(client, "2")).toBe(0);
    expect(await setTransactionReviewed(client, "1", transactionId, true)).toBe(true);
    expect(await countTransactionsNeedingReview(client, "1")).toBe(0);
  });

  it("counts pending Inbox documents per workspace", async () => {
    await client.query(
      `INSERT INTO document_inbox
         (workspace_id, file_name, original_name, mime, size, sha256, kind, status)
       VALUES (1, 'receipt.pdf', 'receipt.pdf', 'application/pdf', 10, 'abc123', 'receipt', 'pending')`,
    );
    expect(await countPendingInbox(client, "1")).toBe(1);
    expect(await countPendingInbox(client, "2")).toBe(0);
  });
});
