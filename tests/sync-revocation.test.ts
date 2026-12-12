import { describe, it, expect } from "vitest";

import { getDb } from "@/server/db";
import {
  deleteBankCredentials,
  listBankCredentials,
  saveBankCredentials,
} from "@/server/db/queries/bank-credentials";
import { createSyncRun } from "@/server/db/queries/sync-runs";
import { saveSyncTransactions } from "@/server/db/queries/transactions";

function workspaceId(): number {
  return (getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number })
    .id;
}

function transactionCount(provider: string): number {
  return (
    getDb()
      .prepare("SELECT COUNT(*) AS n FROM transactions WHERE workspace_id = ? AND provider = ?")
      .get(workspaceId(), provider) as { n: number }
  ).n;
}

function syncOne(): { credentialId: number; provider: string } {
  const ws = workspaceId();
  const provider = "hapoalim";
  const credentialId = saveBankCredentials(ws, provider, { password: "secret" });
  const runId = createSyncRun(ws, provider, credentialId, "2026-01-01");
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
        identifier: "rev-1",
      },
    ],
    provider,
    credentialId,
    runId,
    ["1234"],
  );
  return { credentialId, provider };
}

describe("sync revocation leaves the history (P-27)", () => {
  it("keeps the transactions when the credential is removed", () => {
    const { credentialId, provider } = syncOne();
    expect(transactionCount(provider)).toBeGreaterThan(0);

    deleteBankCredentials(workspaceId(), credentialId);

    expect(transactionCount(provider)).toBeGreaterThan(0);
    expect(listBankCredentials(workspaceId()).some((row) => row.id === credentialId)).toBe(false);
  });

  it("does not stop a different provider's sync or hide its rows", () => {
    const ws = workspaceId();
    const first = syncOne();
    const wiseId = saveBankCredentials(ws, "wise", { apiToken: "token" });
    deleteBankCredentials(ws, first.credentialId);

    expect(listBankCredentials(ws).some((row) => row.id === wiseId)).toBe(true);
    expect(transactionCount(first.provider)).toBeGreaterThan(0);
  });

  it("leaves the rows readable through the transaction query after revocation", () => {
    const { credentialId, provider } = syncOne();
    deleteBankCredentials(workspaceId(), credentialId);
    const row = getDb()
      .prepare(
        "SELECT description, charged_amount AS amount FROM transactions WHERE workspace_id = ? AND provider = ? ORDER BY id DESC LIMIT 1",
      )
      .get(workspaceId(), provider) as { description: string; amount: number } | undefined;
    expect(row).toMatchObject({ description: "Supermarket", amount: -120.5 });
  });
});
