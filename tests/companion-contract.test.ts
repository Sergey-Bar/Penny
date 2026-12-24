import { describe, expect, it } from "vitest";
import {
  COMPANION_SCOPE,
  COMPANION_SNAPSHOT_FIELDS,
  companionPairRequestSchema,
  companionPairingQrSchema,
  companionRefreshSignaturePayload,
  companionSnapshotSchema,
  companionPairSignaturePayload,
} from "@penny/contracts";

function snapshot() {
  return {
    schemaVersion: 1,
    revision: "a".repeat(32),
    generatedAt: "2026-12-22T09:00:00.000Z",
    dataAsOf: "2026-12-22",
    sync: { state: "ok", lastSuccessAt: "2026-12-22T08:55:00.000Z" },
    currencyView: {
      baseCurrency: "ILS",
      netWorth: { amount: "125000.50", currency: "ILS" },
      byCurrency: [
        { amount: "125000.50", currency: "ILS" },
        { amount: "3200.00", currency: "USD" },
      ],
    },
    month: {
      from: "2026-12-01",
      to: "2026-12-22",
      income: "18000.00",
      expense: "9200.25",
      net: "8799.75",
      budget: { total: "11000.00", remaining: "1799.75" },
    },
    goals: { count: 3, saved: "22000.00", target: "60000.00" },
    alerts: {
      byKind: {
        budget: 0,
        goals: 1,
        duplicates: 0,
        missing_connection: 0,
        stale_balance: 0,
        refunds: 0,
        card_settlement: 0,
        price: 0,
        other: 0,
      },
      bySeverity: { info: 0, warning: 1, critical: 0 },
    },
  };
}

describe("companion snapshot contract", () => {
  it("accepts a closed aggregate snapshot with decimal amounts", () => {
    const parsed = companionSnapshotSchema.parse(snapshot());
    expect(parsed.currencyView.baseCurrency).toBe("ILS");
    expect(typeof parsed.currencyView.netWorth.amount).toBe("string");
    expect(parsed.month.budget?.remaining).toBe("1799.75");
    expect(COMPANION_SNAPSHOT_FIELDS).toEqual(Object.keys(snapshot()).sort((_a, _b) => 0) as never);
    expect(
      companionSnapshotSchema.safeParse({ ...snapshot(), dataAsOf: "2026-02-30" }).success,
    ).toBe(false);
    const badMonth = { ...snapshot(), month: { ...snapshot().month, to: "2026-13-01" } };
    expect(companionSnapshotSchema.safeParse(badMonth).success).toBe(false);
  });

  it("rejects forbidden free-text fields at every level", () => {
    for (const forbidden of [
      "accounts",
      "transactions",
      "merchant",
      "description",
      "accountNumber",
      "category",
      "notes",
      "token",
      "deviceId",
    ]) {
      expect(
        companionSnapshotSchema.safeParse({ ...snapshot(), [forbidden]: "secret" }).success,
      ).toBe(false);
    }
    const withNested = snapshot() as Record<string, unknown>;
    (withNested.currencyView as Record<string, unknown>).accounts = [{ label: "Leumi" }];
    expect(companionSnapshotSchema.safeParse(withNested).success).toBe(false);
    const withAlertText = snapshot();
    (withAlertText.alerts.byKind as Record<string, unknown>).merchant = 1;
    expect(companionSnapshotSchema.safeParse(withAlertText).success).toBe(false);
  });

  it("requires every amount to be a decimal string, never a number", () => {
    const wrongNetWorth = snapshot();
    (wrongNetWorth.currencyView.netWorth as { amount: unknown }).amount = 125000.5;
    expect(companionSnapshotSchema.safeParse(wrongNetWorth).success).toBe(false);
    const wrongMonth = snapshot();
    (wrongMonth.month as { income: unknown }).income = "18,000";
    expect(companionSnapshotSchema.safeParse(wrongMonth).success).toBe(false);
    const wrongGoal = snapshot();
    (wrongGoal.goals as { saved: unknown }).saved = 22000;
    expect(companionSnapshotSchema.safeParse(wrongGoal).success).toBe(false);
  });

  it("keeps currencies separate: only ILS is the base and each bucket has one currency", () => {
    const mixed = snapshot();
    mixed.currencyView.netWorth.currency = "USD";
    expect(companionSnapshotSchema.safeParse(mixed).success).toBe(false);
    const oneBucket = snapshot();
    (oneBucket.currencyView.byCurrency[0] as { currency: string }).currency = "ILS/EUR";
    expect(companionSnapshotSchema.safeParse(oneBucket).success).toBe(false);
  });
});

describe("companion pairing contract", () => {
  const qr = {
    v: 1,
    host: "home.tailnet.ts.net",
    challenge: "a".repeat(32),
    code: "123456",
  };

  it("accepts only a Tailscale MagicDNS host and six-digit code", () => {
    expect(companionPairingQrSchema.safeParse(qr).success).toBe(true);
    for (const host of [
      "http://home.tailnet.ts.net",
      "https://home.tailnet.ts.net",
      "home.example.com",
      "100.64.0.1",
      "127.0.0.1",
      "localhost",
      "home.ts.net.evil.com",
    ]) {
      expect(companionPairingQrSchema.safeParse({ ...qr, host }).success, host).toBe(false);
    }
    expect(companionPairingQrSchema.safeParse({ ...qr, code: "12345" }).success).toBe(false);
    expect(companionPairingQrSchema.safeParse({ ...qr, token: "pna_x" }).success).toBe(false);
  });

  it("rejects extra fields on the pairing request and pins the companion scope", () => {
    const request = {
      host: qr.host,
      challenge: qr.challenge,
      code: qr.code,
      name: "Phone",
      platform: "ios",
      keyId: "key-1",
      publicKey: "A".repeat(43),
      signature: "B".repeat(64),
    };
    expect(companionPairRequestSchema.safeParse(request).success).toBe(true);
    expect(
      companionPairRequestSchema.safeParse({ ...request, scopes: ["sync:write"] }).success,
    ).toBe(false);
    expect(companionPairRequestSchema.safeParse({ ...request, platform: "web" }).success).toBe(
      false,
    );
    expect(COMPANION_SCOPE).toBe("companion:read");
  });

  it("builds deterministic pair and refresh signature payloads", () => {
    expect(companionPairSignaturePayload("c", "123456")).toBe("PENNY-COMPANION-PAIR\nc\n123456");
    expect(companionRefreshSignaturePayload({ keyId: "k", timestamp: "t", nonce: "n" })).toBe(
      "PENNY-COMPANION-REFRESH\nk\nt\nn",
    );
  });
});
