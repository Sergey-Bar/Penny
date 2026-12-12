import { describe, it, expect } from "vitest";

import { getDb } from "@/server/db";
import { listBankCredentials, saveBankCredentials } from "@/server/db/queries/bank-credentials";
import { createSyncRun } from "@/server/db/queries/sync-runs";
import { saveSyncTransactions } from "@/server/db/queries/transactions";
import { sourceById } from "@/lib/sources";

function workspaceId(): number {
  return (getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number })
    .id;
}

function syncProvider(provider: string, account: string, description: string, amount: number) {
  const ws = workspaceId();
  const credentialId = saveBankCredentials(ws, provider, { password: "secret" });
  const runId = createSyncRun(ws, provider, credentialId, "2026-01-01");
  saveSyncTransactions(
    ws,
    [
      {
        accountNumber: account,
        date: "2026-01-02",
        processedDate: "2026-01-02",
        originalAmount: amount,
        originalCurrency: "ILS",
        chargedAmount: amount,
        description,
        type: "normal",
        status: "completed",
        identifier: `${provider}-1`,
      },
    ],
    provider,
    credentialId,
    runId,
    [account],
  );
  return credentialId;
}

function countFor(provider: string): number {
  return (
    getDb()
      .prepare("SELECT COUNT(*) AS n FROM transactions WHERE workspace_id=? AND provider=?")
      .get(workspaceId(), provider) as { n: number }
  ).n;
}

describe("multiple providers and countries coexist (P-25)", () => {
  it("keeps four credentials from different groups side by side", () => {
    const ids = [
      syncProvider("hapoalim", "1234", "Supermarket", -50),
      syncProvider("max", "5678", "Cafe", -20),
      syncProvider("wise", "EU-1", "EUR transfer", -100),
      syncProvider("ibkr", "U-1", "Broker fee", -5),
    ];
    const listed = listBankCredentials(workspaceId());
    for (const id of ids) expect(listed.some((row) => row.id === id)).toBe(true);
    expect(new Set(listed.map((row) => row.provider)).size).toBeGreaterThanOrEqual(4);
  });

  it("keeps each provider's rows separate", () => {
    expect(countFor("hapoalim")).toBeGreaterThan(0);
    expect(countFor("wise")).toBeGreaterThan(0);
    const rows = getDb()
      .prepare(
        "SELECT provider, description FROM transactions WHERE workspace_id=? AND provider IN ('hapoalim','wise') ORDER BY provider",
      )
      .all(workspaceId()) as { provider: string; description: string }[];
    expect(
      rows.every((row) =>
        row.provider === "hapoalim"
          ? row.description === "Supermarket"
          : row.description === "EUR transfer",
      ),
    ).toBe(true);
  });

  it("groups the registry by bank, card and international without a shared default", () => {
    expect(sourceById("hapoalim")!.group).toBe("bank");
    expect(sourceById("max")!.group).toBe("card");
    expect(sourceById("wise")!.group).toBe("international");
    expect(sourceById("ibkr")!.group).toBe("international");
  });
});
