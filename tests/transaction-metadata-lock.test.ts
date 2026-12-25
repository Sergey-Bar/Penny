import { describe, it, expect, beforeEach } from "vitest";

import { getDb } from "@/server/db";
import { setWorkspaceSetting } from "@/server/db/queries/settings";
import { saveBankCredentials } from "@/server/db/queries/bank-credentials";
import { createSyncRun } from "@/server/db/queries/sync-runs";
import { saveSyncTransactions } from "@/server/db/queries/transactions";

function workspaceId(): number {
  return (getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number })
    .id;
}

function seedSyncedTransaction(): number {
  const ws = workspaceId();
  const credentialId = saveBankCredentials(ws, "hapoalim", { password: "secret" });
  const runId = createSyncRun(ws, "hapoalim", credentialId, "2026-01-01");
  saveSyncTransactions(
    ws,
    [
      {
        accountNumber: "1234",
        date: "2026-01-02",
        processedDate: "2026-01-02",
        originalAmount: -120.5,
        originalCurrency: "ILS",
        chargedAmount: -120.5,
        description: "Supermarket",
        type: "normal",
        status: "completed",
        identifier: "lock-1",
      },
    ],
    "hapoalim",
    credentialId,
    runId,
    ["1234"],
  );
  return (
    getDb()
      .prepare("SELECT id FROM transactions WHERE workspace_id = ? ORDER BY id DESC LIMIT 1")
      .get(ws) as { id: number }
  ).id;
}

function row(id: number) {
  return getDb()
    .prepare(
      "SELECT charged_amount AS amount, date, account_number AS account, description FROM transactions WHERE id = ?",
    )
    .get(id) as { amount: number; date: string; account: string; description: string };
}

function auditCount(action: string): number {
  return (
    getDb()
      .prepare("SELECT COUNT(*) AS n FROM audit_log WHERE workspace_id = ? AND action = ?")
      .get(workspaceId(), action) as { n: number }
  ).n;
}

beforeEach(() => {
  setWorkspaceSetting(
    workspaceId(),
    "household",
    JSON.stringify({
      members: [
        { id: "dana", name: "Dana", role: "me", birthYear: null },
        { id: "omri", name: "Omri", role: "partner", birthYear: null },
      ],
    }),
  );
});

describe("synced row metadata lock (P-24)", () => {
  it("edits tags and owner while amount, date and account stay locked, with an audit row", async () => {
    const id = seedSyncedTransaction();
    const before = row(id);
    const { PATCH } = await import("@/app/api/transactions/[id]/route");
    const response = await PATCH(
      new Request(`http://localhost/api/transactions/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-workspace-id": String(workspaceId()) },
        body: JSON.stringify({
          tags: ["vacation"],
          owner: "dana",
          amount: 1,
          date: "1999-01-01",
          accountNumber: "999",
        }),
      }),
      { params: Promise.resolve({ id: String(id) }) },
    );

    expect(response.status).toBe(200);
    expect(row(id)).toEqual(before);
    expect(
      (getDb().prepare("SELECT owner FROM transactions WHERE id = ?").get(id) as { owner: string })
        .owner,
    ).toBe("dana");
    expect(
      (
        getDb().prepare("SELECT tag FROM transaction_tags WHERE transaction_id = ?").all(id) as {
          tag: string;
        }[]
      ).map((row) => row.tag),
    ).toEqual(["vacation"]);
    expect(auditCount("transaction.metadata.update")).toBeGreaterThan(0);
  });

  it("validates the transaction id and reports a missing row on edits", async () => {
    const category = getDb()
      .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
      .get(workspaceId()) as { id: number };
    const { PUT, PATCH } = await import("@/app/api/transactions/[id]/route");
    const request = (method: string, body: unknown) =>
      new Request("http://localhost/api/transactions/x", {
        method,
        headers: { "content-type": "application/json", "x-workspace-id": String(workspaceId()) },
        body: JSON.stringify(body),
      });

    const badPut = await PUT(request("PUT", { categoryId: category.id }), {
      params: Promise.resolve({ id: "abc" }),
    });
    expect(badPut.status).toBe(400);
    const missingPut = await PUT(request("PUT", { categoryId: category.id }), {
      params: Promise.resolve({ id: "999999999" }),
    });
    expect(missingPut.status).toBe(404);
    const badPatch = await PATCH(request("PATCH", { tags: ["trip"] }), {
      params: Promise.resolve({ id: "1.5" }),
    });
    expect(badPatch.status).toBe(400);
    const missingKind = await PATCH(request("PATCH", { kind: "transfer" }), {
      params: Promise.resolve({ id: "999999999" }),
    });
    expect(missingKind.status).toBe(404);
  });

  it("edits the category while the amount stays locked, with an audit row", async () => {
    const id = seedSyncedTransaction();
    const before = row(id);
    const category = getDb()
      .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
      .get(workspaceId()) as { id: number };
    const { PUT } = await import("@/app/api/transactions/[id]/route");
    const response = await PUT(
      new Request(`http://localhost/api/transactions/${id}`, {
        method: "PUT",
        headers: { "content-type": "application/json", "x-workspace-id": String(workspaceId()) },
        body: JSON.stringify({ categoryId: category.id, chargedAmount: 1 }),
      }),
      { params: Promise.resolve({ id: String(id) }) },
    );

    expect(response.status).toBe(200);
    expect(row(id)).toEqual(before);
    expect(auditCount("transaction.category.update")).toBeGreaterThan(0);
  });
});
