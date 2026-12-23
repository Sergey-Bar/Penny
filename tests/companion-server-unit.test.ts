import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const consumeRateLimit = vi.fn();
const getRemoteAccess = vi.fn();
const getCompanionSnapshot = vi.fn();

vi.mock("@penny/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@penny/db")>()),
  consumeRateLimit,
  getCompanionSnapshot,
}));
vi.mock("@/server/remote-access/config", () => ({ getRemoteAccess }));

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-companion-unit-"));
process.env.PENNY_DATA_DIR = dataDir;

const auth = await import("../src/server/companion/auth");
const cache = await import("../src/server/companion/snapshot-cache");

function snapshot() {
  return {
    schemaVersion: 1,
    revision: "a".repeat(32),
    generatedAt: "2026-12-22T09:00:00.000Z",
    dataAsOf: "2026-12-22",
    sync: { state: "ok", lastSuccessAt: "2026-12-22T08:55:00.000Z" },
    currencyView: {
      baseCurrency: "ILS",
      netWorth: { amount: "100.00", currency: "ILS" },
      byCurrency: [{ amount: "100.00", currency: "ILS" }],
    },
    month: {
      from: "2026-12-01",
      to: "2026-12-22",
      income: "0.00",
      expense: "100.00",
      net: "-100.00",
      budget: { total: "200.00", remaining: "100.00" },
    },
    goals: { count: 1, saved: "10.00", target: "100.00" },
    alerts: {
      byKind: {
        budget: 0,
        goals: 0,
        duplicates: 0,
        missing_connection: 0,
        stale_balance: 0,
        refunds: 0,
        card_settlement: 0,
        price: 0,
        other: 0,
      },
      bySeverity: { info: 0, warning: 0, critical: 0 },
    },
  };
}

describe("companion server helpers", () => {
  beforeEach(() => {
    consumeRateLimit.mockReset();
    getRemoteAccess.mockReset();
    getCompanionSnapshot.mockReset();
    cache.clearCompanionSnapshotCache();
    fs.rmSync(path.join(dataDir, ".app-lock.json"), { force: true });
  });

  it("checks the app lock, decodes headers and base64, and hashes bodies", async () => {
    expect(() => auth.assertCompanionUnlocked()).not.toThrow();
    fs.writeFileSync(path.join(dataDir, ".app-lock.json"), "{}");
    expect(() => auth.assertCompanionUnlocked()).toThrow(/locked/i);
    fs.rmSync(path.join(dataDir, ".app-lock.json"), { force: true });

    expect(auth.bodySha256("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(auth.decodeBase64Flexible("YWJj").toString()).toBe("abc");
    expect(auth.decodeBase64Flexible("YWJjZA").toString()).toBe("abcd");
    expect(auth.decodeBase64Flexible("YWJjZA==").toString()).toBe("abcd");
    expect(() => auth.decodeBase64Flexible("not base64!!")).toThrow(/base64/i);

    const request = new Request("http://127.0.0.1/api/v3/companion/snapshot", {
      headers: {
        authorization: `Bearer pna_${"a".repeat(43)}`,
        "x-penny-timestamp": "2026-12-22T09:00:00.000Z",
        "x-penny-nonce": "n".repeat(20),
        "x-penny-signature": "s".repeat(40),
        "x-forwarded-for": "203.0.113.5",
      },
    });
    expect(auth.companionSignedHeaders(request)).toMatchObject({
      timestamp: "2026-12-22T09:00:00.000Z",
      nonce: "n".repeat(20),
    });
    expect(typeof auth.companionClientKey(request)).toBe("string");
    expect(() =>
      auth.companionSignedHeaders(new Request("http://127.0.0.1/api/v3/companion/snapshot")),
    ).toThrow(/headers/i);
  });

  it("allows only Tailscale Serve proxy mode and rate-limits through the db helper", async () => {
    getRemoteAccess.mockReturnValue({
      mode: "proxy",
      host: "home.example.ts.net",
      users: ["owner@example.com"],
    });
    expect(auth.companionTailscaleHost()).toBe("home.example.ts.net");

    for (const remote of [
      { mode: "named", host: "home.example.ts.net", users: ["owner"] },
      { mode: "proxy", host: "localhost", users: ["owner"] },
      { mode: "proxy", host: "home.example.ts.net", users: [] },
    ]) {
      getRemoteAccess.mockReturnValue(remote);
      expect(() => auth.companionTailscaleHost()).toThrow(/Tailscale/i);
    }

    consumeRateLimit.mockResolvedValue({ allowed: true });
    await expect(
      auth.companionRateLimit({} as never, "scope", "key", 5, 1000),
    ).resolves.toBeUndefined();
    expect(consumeRateLimit).toHaveBeenCalledWith(
      {},
      { scope: "scope", key: "key", limit: 5, windowMs: 1000 },
    );
    consumeRateLimit.mockResolvedValue({ allowed: false });
    await expect(
      auth.companionRateLimit({} as never, "scope", "key", 5, 1000),
    ).rejects.toMatchObject({
      status: 429,
      code: "rate_limited",
    });
  });

  it("caches a validated snapshot per workspace range and fails on a schema break", async () => {
    getCompanionSnapshot.mockResolvedValue(snapshot());
    const first = await cache.getCachedCompanionSnapshot(
      {} as never,
      "7",
      { from: "2026-12-01", to: "2026-12-22" },
      1000,
    );
    expect(first.etag).toBe(`"${"a".repeat(32)}"`);
    expect(JSON.parse(first.serialized).schemaVersion).toBe(1);
    const second = await cache.getCachedCompanionSnapshot(
      {} as never,
      "7",
      { from: "2026-12-01", to: "2026-12-22" },
      2000,
    );
    expect(second).toEqual(first);
    expect(getCompanionSnapshot).toHaveBeenCalledTimes(1);

    await cache.getCachedCompanionSnapshot({} as never, "8", {
      from: "2026-12-01",
      to: "2026-12-22",
    });
    expect(getCompanionSnapshot).toHaveBeenLastCalledWith(expect.anything(), "8", {
      from: "2026-12-01",
      to: "2026-12-22",
    });
    expect(getCompanionSnapshot).toHaveBeenCalledTimes(2);

    getCompanionSnapshot.mockResolvedValue({ bad: true });
    await expect(
      cache.getCachedCompanionSnapshot({} as never, "9", { from: "2026-12-01", to: "2026-12-22" }),
    ).rejects.toThrow(/closed schema/);
  });
});
