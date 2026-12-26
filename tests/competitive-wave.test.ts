import { describe, expect, it } from "vitest";
import { normalizeSections, packCsv, sectionCsv, normalizeReportView } from "@/lib/report-pack";
import {
  generateApiToken,
  hashApiToken,
  isValidTokenFormat,
  normalizeTokenScopes,
  checkRateLimit,
  isLoopbackAddress,
} from "@/lib/api-tokens";
import {
  validateWebhookUrl,
  webhookSignature,
  verifyWebhookSignature,
  nextWebhookAttempt,
  normalizeWebhookEvents,
} from "@/lib/webhooks";
import { reconcileWithholding, normalizeWithholdingRecord } from "@/lib/withholding";
import { validateWatchAddress, parseWatchBalance, watchValue } from "@/lib/crypto-address";
import { validateComparable, summarizeComparables } from "@/lib/property-comparables";
import { toBeancount } from "@/lib/beancount";
import { localOcrAvailable, runLocalOcr } from "@/server/documents/local-ocr";

describe("report pack", () => {
  it("normalizes sections in canonical order and rejects empty/unknown", () => {
    expect(normalizeSections(["goals", "cashflow"])).toEqual(["cashflow", "goals"]);
    expect(normalizeSections([])).toBeNull();
    expect(normalizeSections(["nope"])).toBeNull();
  });
  it("escapes CSV cells and validates saved views", () => {
    const csv = packCsv({
      from: "2026-01-01",
      to: "2026-12-31",
      locale: "he",
      generatedAt: "2026-12-23",
      sections: [
        { id: "cashflow", title: "Cash, flow", headers: ["a", "b"], rows: [['x,"y"', 3]] },
      ],
    });
    expect(csv).toContain('"x,""y"""');
    expect(
      normalizeReportView({
        id: "v1",
        name: "Annual",
        from: "2026-01-01",
        to: "2026-12-31",
        sections: ["goals", "cashflow"],
      })?.sections,
    ).toEqual(["cashflow", "goals"]);
    expect(normalizeReportView({ id: "x" })).toBeNull();
  });
  it("section CSV uses canonical escaping", () => {
    expect(sectionCsv({ id: "tax", title: "Tax", headers: ["a"], rows: [["b"]] })).toBe("a\r\nb");
  });
});

describe("api tokens and webhooks", () => {
  it("generates hashed read-only tokens and validates scopes", () => {
    const token = generateApiToken();
    expect(isValidTokenFormat(token)).toBe(true);
    expect(hashApiToken(token)).toHaveLength(64);
    expect(normalizeTokenScopes(["read:reports", "read:transactions"])).toEqual([
      "read:transactions",
      "read:reports",
    ]);
    expect(normalizeTokenScopes(["write:transactions"])).toBeNull();
    expect(isLoopbackAddress("127.0.0.1")).toBe(true);
    expect(isLoopbackAddress("::ffff:127.0.0.1")).toBe(true);
    expect(isLoopbackAddress("10.0.0.1")).toBe(false);
    const first = checkRateLimit([], 1000, 2, 60_000);
    const second = checkRateLimit(first.kept, 2000, 2, 60_000);
    const third = checkRateLimit(second.kept, 3000, 2, 60_000);
    expect([first.allowed, second.allowed, third.allowed]).toEqual([true, true, false]);
  });
  it("blocks SSRF webhook targets and signs/verifies with replay window", () => {
    for (const bad of [
      "http://example.com/hook",
      "https://127.0.0.1/hook",
      "https://10.1.2.3/hook",
      "https://169.254.169.254/latest",
      "https://localhost/hook",
      "https://user:pass@example.com/hook",
      "file:///etc/passwd",
    ]) {
      expect(validateWebhookUrl(bad).ok, bad).toBe(false);
    }
    expect(validateWebhookUrl("https://hooks.example.com/penny").ok).toBe(true);
    const sig = webhookSignature("secret", '{"a":1}', 1000);
    expect(verifyWebhookSignature("secret", '{"a":1}', sig, 1000)).toBe(true);
    expect(verifyWebhookSignature("secret", '{"a":1}', sig, 2000)).toBe(false);
    expect(verifyWebhookSignature("other", '{"a":1}', sig, 1000)).toBe(false);
    expect(normalizeWebhookEvents(["goals"])).toBeNull();
    expect(normalizeWebhookEvents(["sync.completed"])).toEqual(["sync.completed"]);
    expect(nextWebhookAttempt(1, 0)).toMatchObject({ retry: true, delaySeconds: 60 });
    expect(nextWebhookAttempt(5, 0)).toMatchObject({ retry: false, nextAt: null });
  });
});

describe("withholding, crypto, comparables, beancount, local OCR", () => {
  it("reconciles actual vs estimated withholding with tolerance", () => {
    expect(
      normalizeWithholdingRecord({
        id: "a",
        year: 2025,
        source: "form106",
        kind: "income_tax",
        actual: 100,
        estimated: 120,
      }),
    ).not.toBeNull();
    expect(
      normalizeWithholdingRecord({
        id: "a",
        year: 1999,
        source: "form106",
        kind: "income_tax",
        actual: 1,
        estimated: 1,
      }),
    ).toBeNull();
    const rows = reconcileWithholding([
      { id: "a", year: 2025, source: "form106", kind: "income_tax", actual: 100, estimated: 120 },
      { id: "b", year: 2025, source: "bank", kind: "income_tax", actual: 200, estimated: 200.4 },
    ]);
    expect(rows.find((row) => row.id === "a")).toMatchObject({
      difference: -20,
      status: "under",
    });
    expect(rows.find((row) => row.id === "b")).toMatchObject({ status: "matched" });
  });
  it("validates watch-only addresses and never invents a price", () => {
    expect(validateWatchAddress("bitcoin", "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh").ok).toBe(
      true,
    );
    expect(validateWatchAddress("bitcoin", "xprv-not-allowed").ok).toBe(false);
    expect(validateWatchAddress("ethereum", "0x1234").ok).toBe(false);
    expect(
      parseWatchBalance("bitcoin", {
        chain_stats: { funded_txo_sum: 100_000_000, spent_txo_sum: 25_000_000 },
      }),
    ).toEqual({ native: 0.75, symbol: "BTC" });
    expect(parseWatchBalance("bitcoin", {})).toEqual({ native: null, symbol: "BTC" });
    expect(watchValue(2, null)).toEqual({ native: 2, priceUsd: null, valueUsd: null });
  });
  it("accepts only official comparables and labels the range", () => {
    const rows = [1, 2, 3].map((i) => ({
      source: "Official Land Registry",
      official: true,
      sourceUrl: "https://example.gov.il/data",
      date: `2026-0${i}-01`,
      region: "Tel Aviv",
      price: 2_000_000 + i * 100_000,
      areaSqm: 100,
    }));
    expect(summarizeComparables(rows)?.label).toBe("official_comparable_range");
    expect(summarizeComparables([{ ...rows[0], official: false }])).toBeNull();
    expect(validateComparable({ ...rows[0], region: "" })).toBeNull();
  });
  it("renders balanced Beancount postings", () => {
    const text = toBeancount([
      {
        id: 1,
        date: "2026-11-01",
        description: 'Shop "A"',
        chargedAmount: -50,
        currency: "ILS",
        kind: "expense",
        account: "1234",
        provider: "visa",
        category: "Groceries",
        tags: ["weekly"],
      },
    ]);
    expect(text).toContain('2026-11-01 * #weekly "Shop \\"A\\""');
    expect(text).toContain("Expenses:Groceries  50.00 ILS");
    expect(text).toContain("Assets:visa:1234");
  });
  it("reports local OCR unavailable without network", async () => {
    const old = process.env.PENNY_LOCAL_OCR_BIN;
    delete process.env.PENNY_LOCAL_OCR_BIN;
    expect(localOcrAvailable()).toBe(false);
    await expect(runLocalOcr(new Uint8Array([1]))).rejects.toMatchObject({
      code: "local_ocr_unavailable",
    });
    if (old !== undefined) process.env.PENNY_LOCAL_OCR_BIN = old;
  });
});
