import { describe, expect, it } from "vitest";
import { companionSnapshotSchema } from "@penny/contracts";
import {
  assertCompanionUrl,
  normalizeCompanionHost,
  parsePairingQrText,
  validateCompanionHost,
} from "../mobile/src/security/host";
import {
  INITIAL_SNAPSHOT_STATE,
  backoffDelayMs,
  retryDelayForFailure,
  shouldPoll,
  shouldRequireLock,
  snapshotReducer,
} from "../mobile/src/sync/state-machine";
import {
  formatDate,
  formatDecimalMoney,
  formatPercent,
  formatRelativeTime,
  intlLocale,
  parseDecimalAmount,
} from "../mobile/src/format";
import { DEMO_SNAPSHOT } from "../mobile/src/demo";
import { LOCALES, assertComplete, translate } from "../mobile/src/i18n";

describe("mobile host and QR validation", () => {
  it("accepts only a Tailscale MagicDNS host", () => {
    expect(normalizeCompanionHost("Home.Tailnet.ts.net")).toBe("home.tailnet.ts.net");
    expect(normalizeCompanionHost("home.tailnet.ts.net.")).toBe("home.tailnet.ts.net");
    for (const bad of [
      "http://home.tailnet.ts.net",
      "https://home.tailnet.ts.net",
      "home.example.com",
      "home.ts.net",
      "localhost",
      "127.0.0.1",
      "100.64.0.5",
      "[::1]",
      "home.tailnet.ts.net:443",
      "user@home.tailnet.ts.net",
      "home.tailnet.ts.net/path",
    ]) {
      expect(normalizeCompanionHost(bad), bad).toBeNull();
    }
    expect(validateCompanionHost("home.tailnet.ts.net")).toEqual({
      ok: true,
      host: "home.tailnet.ts.net",
      baseUrl: "https://home.tailnet.ts.net",
    });
  });

  it("rejects http, IPs, ports, credentials and cross-host URLs", () => {
    expect(
      assertCompanionUrl(
        "https://home.tailnet.ts.net/api/v3/companion/snapshot",
        "home.tailnet.ts.net",
      ).hostname,
    ).toBe("home.tailnet.ts.net");
    expect(() => assertCompanionUrl("http://home.tailnet.ts.net/x", "home.tailnet.ts.net")).toThrow(
      /insecure_url/,
    );
    expect(() =>
      assertCompanionUrl("https://other.tailnet.ts.net/x", "home.tailnet.ts.net"),
    ).toThrow(/host_mismatch/);
    expect(() => assertCompanionUrl("https://127.0.0.1/x", "home.tailnet.ts.net")).toThrow(
      /host_mismatch/,
    );
    expect(() =>
      assertCompanionUrl("https://user:pass@home.tailnet.ts.net/x", "home.tailnet.ts.net"),
    ).toThrow(/invalid_url/);
    expect(() =>
      assertCompanionUrl("https://home.tailnet.ts.net:8443/x", "home.tailnet.ts.net"),
    ).toThrow(/invalid_url/);
  });

  it("parses and validates the QR payload strictly", () => {
    const qr = JSON.stringify({
      v: 1,
      host: "home.tailnet.ts.net",
      challenge: "a".repeat(32),
      code: "123456",
    });
    expect(parsePairingQrText(qr)).toMatchObject({
      ok: true,
      host: "home.tailnet.ts.net",
      baseUrl: "https://home.tailnet.ts.net",
      code: "123456",
    });
    expect(parsePairingQrText("not json")).toMatchObject({ ok: false, code: "invalid_qr" });
    expect(parsePairingQrText(JSON.stringify({ ...JSON.parse(qr), v: 2 }))).toMatchObject({
      ok: false,
      code: "unsupported_qr",
    });
    expect(
      parsePairingQrText(JSON.stringify({ ...JSON.parse(qr), host: "http://home.tailnet.ts.net" })),
    ).toMatchObject({ ok: false, code: "invalid_host" });
    expect(parsePairingQrText(JSON.stringify({ ...JSON.parse(qr), code: "12345" }))).toMatchObject({
      ok: false,
    });
    expect(parsePairingQrText(JSON.stringify({ ...JSON.parse(qr), token: "pna_x" }))).toMatchObject(
      { ok: false },
    );
  });
});

describe("mobile polling state machine", () => {
  it("backs off 10→20→40→60 seconds with bounded jitter", () => {
    expect(backoffDelayMs(1, 0.5)).toBe(10_000);
    expect(backoffDelayMs(2, 0.5)).toBe(20_000);
    expect(backoffDelayMs(3, 0.5)).toBe(40_000);
    expect(backoffDelayMs(4, 0.5)).toBe(60_000);
    expect(backoffDelayMs(9, 0.5)).toBe(60_000);
    expect(backoffDelayMs(1, 0)).toBe(8_000);
    expect(backoffDelayMs(1, 1)).toBe(12_000);
    expect(retryDelayForFailure("rate_limited", 1, 45_000)).toBe(45_000);
    expect(retryDelayForFailure("rate_limited", 1, 999_999)).toBe(300_000);
  });

  it("handles success, 304, offline, locked and revoked transitions", () => {
    const started = snapshotReducer(INITIAL_SNAPSHOT_STATE, { type: "start", at: 1000 });
    expect(started.phase).toBe("loading");
    const ready = snapshotReducer(started, {
      type: "success",
      at: 2000,
      snapshot: DEMO_SNAPSHOT,
      etag: '"abc"',
    });
    expect(ready.phase).toBe("ready");
    expect(ready.snapshot?.revision).toBe(DEMO_SNAPSHOT.revision);
    expect(ready.etag).toBe('"abc"');

    const offline = snapshotReducer(ready, {
      type: "failure",
      at: 3000,
      kind: "offline",
    });
    expect(offline.phase).toBe("offline");
    expect(offline.snapshot).not.toBeNull();
    expect(offline.consecutiveFailures).toBe(1);
    expect(offline.nextRetryAt).toBeGreaterThan(3000);

    const notModified = snapshotReducer(offline, { type: "not_modified", at: 4000 });
    expect(notModified.phase).toBe("ready");
    expect(notModified.consecutiveFailures).toBe(0);

    const revoked = snapshotReducer(ready, { type: "failure", at: 5000, kind: "revoked" });
    expect(revoked.phase).toBe("revoked");
    expect(revoked.snapshot).toBeNull();

    const locked = snapshotReducer(ready, { type: "failure", at: 5000, kind: "locked" });
    expect(locked.phase).toBe("locked");
    expect(locked.snapshot).toBeNull();
    expect(snapshotReducer(locked, { type: "reset" })).toEqual(INITIAL_SNAPSHOT_STATE);
  });

  it("polls only in the foreground while paired and unlocked", () => {
    expect(shouldPoll({ appActive: true, locked: false, paired: true })).toBe(true);
    expect(shouldPoll({ appActive: false, locked: false, paired: true })).toBe(false);
    expect(shouldPoll({ appActive: true, locked: true, paired: true })).toBe(false);
    expect(shouldPoll({ appActive: true, locked: false, paired: false })).toBe(false);
    expect(shouldPoll({ appActive: true, locked: false, paired: true, revoked: true })).toBe(false);
  });

  it("locks after a 60-second background timeout", () => {
    expect(shouldRequireLock(null, 100_000)).toBe(false);
    expect(shouldRequireLock(100_000, 159_999)).toBe(false);
    expect(shouldRequireLock(100_000, 160_000)).toBe(true);
  });
});

describe("mobile formatting and locale", () => {
  it("parses and formats decimal strings without float aggregation", () => {
    expect(parseDecimalAmount("1234.5")).toEqual({
      negative: false,
      whole: "1234",
      fraction: "50",
    });
    expect(parseDecimalAmount("-0.2")).toEqual({ negative: true, whole: "0", fraction: "20" });
    expect(parseDecimalAmount("fast")).toEqual({ negative: false, whole: "0", fraction: "00" });
    const formatted = formatDecimalMoney("1234.50", "ILS", "en-US");
    expect(formatted).toContain("1,234.50");
    expect(formatted).toContain("₪");
    const large = formatDecimalMoney("123456789012345678.90", "ILS", "en-US");
    expect(large).toContain("123,456,789,012,345,678.90");
    expect(formatDecimalMoney("-10.00", "ILS", "en-US")).toContain("-");
    expect(formatPercent(0.5, "en-US")).toBe("50%");
    expect(formatPercent(2, "en-US")).toBe("100%");
    expect(intlLocale("en")).toBe("en-US");
    expect(intlLocale("fr")).toBe("fr-FR");
    expect(intlLocale("he")).toBe("he-IL");
    expect(intlLocale("ru")).toBe("ru-RU");
    expect(formatDecimalMoney("1234.50", "ILS", "en")).toContain("1,234.50");
    expect(formatDecimalMoney("1234.50", "ILS", "en")).not.toContain("\u202f");
    expect(formatDate("2026-12-22", "en-US")).toContain("22");
    expect(formatDate("2026-12-22", "en-US")).toContain("2026");
  });

  it("formats relative times with Intl", () => {
    const now = Date.parse("2026-12-22T10:00:00Z");
    expect(formatRelativeTime("2026-12-22T09:59:30Z", now, "en-US")).toMatch(/30 seconds/);
    expect(formatRelativeTime(null, now, "en-US")).toBe("—");
    expect(formatRelativeTime("garbage", now, "en-US")).toBe("—");
  });

  it("ships complete French, English, Hebrew and Russian dictionaries", () => {
    for (const locale of LOCALES) {
      expect(() => assertComplete(locale)).not.toThrow();
    }
    expect(translate("fr", "pairAction")).toBe("Appairer");
    expect(translate("he", "pairAction")).toBe("חיבור");
    expect(translate("ru", "pairAction")).toBe("Подключить");
    expect(translate("en", "pairAction")).toBe("Pair");
  });

  it("demo snapshot satisfies the closed companion contract", () => {
    expect(companionSnapshotSchema.safeParse(DEMO_SNAPSHOT).success).toBe(true);
    expect(DEMO_SNAPSHOT.schemaVersion).toBe(1);
  });
});
