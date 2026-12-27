import { expect, it } from "vitest";
import { describe as group } from "vitest";
import {
  connectorMetadata,
  connectorStatus,
  CONNECTOR_PROVIDERS,
  connect,
  externalAccounts,
  fetchAccountMetadata,
  fetchBalances,
  fetchTransactions,
  listExternalAccounts,
  revoke,
  testConnection,
} from "@/server/aggregators/connector-sdk";

function fakeFetch(handler: (url: URL) => unknown) {
  return (async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = new URL(String(input));
    return new Response(JSON.stringify(handler(url)), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
}

const monobankFetch = fakeFetch((url) => {
  if (url.pathname === "/personal/client-info") {
    return { accounts: [{ id: "acc-1", balance: 20000, currencyCode: 980 }] };
  }
  return [{ id: "tx-1", time: 1797206400, amount: -1000, description: "Shop" }];
});

group("connector SDK contract", () => {
  it("exposes the full contract for every BYOP provider", () => {
    for (const provider of CONNECTOR_PROVIDERS) {
      const metadata = connectorMetadata(provider);
      expect(metadata.provider).toBe(provider);
      expect(metadata.authKind).toBeTruthy();
      expect(metadata.historyLimit.length).toBeGreaterThan(3);
      expect(metadata.termsUrl).toMatch(/^https:\/\//);
      expect(metadata.lastVerified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("connects, tests, lists accounts, fetches balances and transactions, and revokes locally", async () => {
    const credentials = { token: "mono-token" };
    const startDate = new Date("2026-12-01T00:00:00Z");
    const options = { startDate, fetchImpl: monobankFetch };
    const connected = await connect("monobank", credentials, options);
    expect(connected.ok).toBe(true);
    expect(connected.accounts).toHaveLength(1);
    expect(connected.transactions[0]?.chargedAmount).toBe(-10);
    expect((await listExternalAccounts("monobank", credentials, options))[0]).toMatchObject({
      accountNumber: "monobank:acc-1",
      balance: 200,
    });
    expect(await fetchBalances("monobank", credentials, options)).toEqual([
      { accountNumber: "monobank:acc-1", balance: 200 },
    ]);
    const metadata = await fetchAccountMetadata("monobank", credentials, options);
    expect(metadata.accounts).toHaveLength(1);
    expect(metadata.metadata.provider).toBe("monobank");
    expect(externalAccounts("monobank", connected.accounts)).toHaveLength(1);
    expect(
      (await fetchTransactions("monobank", credentials, options)).map((row) => row.chargedAmount),
    ).toEqual([-10]);
    expect(await testConnection("monobank", credentials, options)).toMatchObject({
      ok: true,
      accounts: 1,
    });
    const revoked = await revoke("monobank", { reason: "user" });
    expect(revoked).toEqual({
      revoked: true,
      provider: "monobank",
      provenanceKept: true,
      reason: "user",
    });
  });

  it("reports a failed test without leaking credentials", async () => {
    const failing = (async () => new Response("nope", { status: 401 })) as unknown as typeof fetch;
    const result = await testConnection(
      "lunchflow",
      { apiKey: "very-secret" },
      { startDate: new Date("2026-12-01"), fetchImpl: failing },
    );
    expect(result.ok).toBe(false);
    expect(result.message).toContain("lunchflow");
    expect(result.message).not.toContain("very-secret");
  });

  it("maps connection status states for expiry, consent and failure codes", () => {
    const now = "2026-12-24T00:00:00.000Z";
    expect(connectorStatus({ now, credentialExpiresAt: "2026-12-20T00:00:00.000Z" })).toBe(
      "expired",
    );
    expect(connectorStatus({ now, credentialExpiresAt: "2026-12-28T00:00:00.000Z" })).toBe(
      "expiring_soon",
    );
    expect(connectorStatus({ now, credentialExpiresAt: "2027-02-01T00:00:00.000Z" })).toBe(
      "active",
    );
    expect(connectorStatus({ now, consentExpiresAt: "2026-12-24T00:00:00.000Z" })).toBe("expired");
    expect(connectorStatus({ now, lastErrorCode: "unauthorized" })).toBe("expired");
    expect(connectorStatus({ now, lastErrorCode: "forbidden" })).toBe("needs_credential_update");
    expect(connectorStatus({ now, lastErrorCode: "consent_revoked" })).toBe("consent_revoked");
    expect(connectorStatus({ now, lastErrorCode: "rate_limit" })).toBe("reconnecting");
    expect(connectorStatus({ now })).toBe("active");
  });
});
