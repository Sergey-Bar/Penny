import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/aggregators/byop", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/aggregators/byop")>();
  return { ...actual, connectByop: vi.fn(actual.connectByop) };
});

import { connectByop } from "@/server/aggregators/byop";
import {
  connectorMetadata,
  connectorStatus,
  connect,
  externalAccounts,
  fetchBalances,
  fetchTransactions,
  listExternalAccounts,
  revoke,
  testConnection,
} from "@/server/aggregators/connector-sdk";

const mockedConnectByop = vi.mocked(connectByop);

describe("connector SDK branch coverage", () => {
  it("defaults the status clock and ignores unparseable expiry dates", () => {
    const future = "2999-01-01T00:00:00.000Z";
    expect(connectorStatus({ consentExpiresAt: future })).toBe("active");
    expect(connectorStatus({ consentExpiresAt: "not-a-date" })).toBe("active");
    expect(connectorStatus({ credentialExpiresAt: "not-a-date", lastErrorCode: "expired" })).toBe(
      "expired",
    );
    const now = "2026-12-24T00:00:00.000Z";
    expect(connectorStatus({ now, lastErrorCode: "needs_credential_update" })).toBe(
      "needs_credential_update",
    );
    expect(connectorStatus({ now, lastErrorCode: "unavailable" })).toBe("reconnecting");
  });

  it("falls back for unknown metadata and missing optional balances", async () => {
    const meta = connectorMetadata("unknown" as never);
    expect(meta).toMatchObject({
      provider: "unknown",
      region: "Global",
      authKind: "api_key",
      historyLimit: "Provider dependent",
    });
    expect(externalAccounts("monobank", [{ accountNumber: "a", transactions: [] }])).toEqual([
      {
        externalId: "a",
        accountNumber: "a",
        name: "a",
        balance: null,
        currency: null,
      },
    ]);

    mockedConnectByop.mockResolvedValueOnce({ success: true, accounts: [] });
    expect(await listExternalAccounts("monobank", {})).toEqual([]);
    const startArg = mockedConnectByop.mock.calls.at(-1)?.[2];
    expect(startArg).toBeInstanceOf(Date);
    expect(Date.now() - (startArg as Date).getTime()).toBeGreaterThan(29 * 86_400_000);
  });

  it("maps missing balances to null", async () => {
    mockedConnectByop.mockResolvedValueOnce({
      success: true,
      accounts: [{ accountNumber: "a", transactions: [] }],
    });
    expect(await fetchBalances("monobank", {})).toEqual([{ accountNumber: "a", balance: null }]);
  });

  it("uses the provider fallback message when a failed connection has none", async () => {
    mockedConnectByop.mockResolvedValueOnce({ success: false, accounts: [], retryable: false });
    await expect(listExternalAccounts("monobank", {})).rejects.toThrow(
      "monobank connection failed",
    );
    mockedConnectByop.mockResolvedValueOnce({ success: false, accounts: [], retryable: false });
    await expect(fetchTransactions("monobank", {})).rejects.toThrow("monobank connection failed");
    mockedConnectByop.mockResolvedValueOnce({ success: false, accounts: [], retryable: false });
    await expect(fetchBalances("monobank", {})).rejects.toThrow("monobank connection failed");
  });

  it("reports non-Error test failures without throwing", async () => {
    mockedConnectByop.mockResolvedValueOnce({
      success: true,
      accounts: {
        map() {
          throw "plain failure";
        },
      } as never,
    });
    expect(await testConnection("monobank", {})).toEqual({
      ok: false,
      message: "monobank: connection failed",
      accounts: 0,
    });
  });

  it("passes through failed connect results and revoke defaults", async () => {
    mockedConnectByop.mockResolvedValueOnce({
      success: false,
      accounts: [],
      errorMessage: "boom",
      retryable: true,
    });
    expect(await connect("monobank", {})).toEqual({
      ok: false,
      accounts: [],
      transactions: [],
      error: "boom",
      retryable: true,
    });
    expect(await revoke("plaid")).toEqual({
      revoked: true,
      provider: "plaid",
      provenanceKept: true,
      reason: "user",
    });
    expect(await revoke("plaid", { reason: "error" })).toMatchObject({ reason: "error" });
  });
});
