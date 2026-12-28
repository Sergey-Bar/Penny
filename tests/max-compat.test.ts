import { describe, expect, it, vi } from "vitest";
import {
  isMaxLoginFailed,
  normalizeMaxTransactionRow,
  normalizeMaxTransactionsPayload,
  prepareMaxPage,
  rewriteMaxEvaluateResult,
} from "@/server/scrapers/max-compat";

const row = (overrides: Record<string, unknown> = {}) => ({
  shortCardNumber: "1234",
  purchaseDate: "2026-11-02T10:00:00.000Z",
  paymentDate: "2026-12-02T10:00:00.000Z",
  actualPaymentAmount: "120.5",
  paymentCurrency: 376,
  originalCurrency: "ILS",
  originalAmount: 120.5,
  planName: "העברה לסל מצטבר",
  planTypeId: 1,
  comments: "",
  merchantName: "חנות לבדיקה",
  categoryId: 1,
  dealData: { arn: "arn-1" },
  ...overrides,
});

describe("normalizeMaxTransactionRow", () => {
  it("maps the accumulating-basket transfer plan to a normal transaction", () => {
    const result = normalizeMaxTransactionRow(row());
    expect(result.planName).toBe("רגילה");
    expect(result.originalAmount).toBe(120.5);
    expect(result.dealData).toEqual({ arn: "arn-1" });
  });

  it("maps another unseen plan name by its plan type instead of aborting the sync", () => {
    expect(normalizeMaxTransactionRow(row({ planName: "הלוואה ברגע למולטי" })).planName).toBe(
      "רגילה",
    );
    expect(
      normalizeMaxTransactionRow(row({ planName: "תכנית חדשה", planTypeId: 1 })).planName,
    ).toBe("רגילה");
    expect(
      normalizeMaxTransactionRow(row({ planName: "תכנית חדשה", planTypeId: 2 })).planName,
    ).toBe("תשלומים");
    expect(
      normalizeMaxTransactionRow(row({ planName: "תכנית חדשה", planTypeId: "3" })).planName,
    ).toBe("תשלומים");
    expect(
      normalizeMaxTransactionRow(row({ planName: "תכנית חדשה", planTypeId: 99 })).planName,
    ).toBe("רגילה");
    expect(
      normalizeMaxTransactionRow(row({ planName: "תכנית חדשה", planTypeId: null })).planName,
    ).toBe("רגילה");
  });

  it("leaves known plan names untouched, including the library's tab cleanup", () => {
    for (const planName of ["רגילה", "תשלומים", "קרדיט-מחוץ למסגרת", 'אינטרנט/חו"ל']) {
      const input = row({ planName });
      expect(normalizeMaxTransactionRow(input)).toBe(input);
    }
    const withTab = row({ planName: "דחוי 2 ח'\tתשלומים" });
    const cleanedTab = normalizeMaxTransactionRow(withTab);
    expect(cleanedTab).not.toBe(withTab);
    expect(cleanedTab.planName).toBe("דחוי 2 ח' תשלומים");
    const withTabs = row({ planName: "דחוי\t2 ח'\tתשלומים" });
    expect(normalizeMaxTransactionRow(withTabs).planName).toBe("דחוי 2 ח' תשלומים");
  });

  it("replaces a missing merchant name with an empty string so mapping cannot throw", () => {
    expect(normalizeMaxTransactionRow(row({ merchantName: null })).merchantName).toBe("");
    expect(normalizeMaxTransactionRow(row({ merchantName: 7 })).merchantName).toBe("");
    const valid = row({ planName: "רגילה" });
    expect(normalizeMaxTransactionRow(valid)).toBe(valid);
  });

  it("ignores summary rows without a plan name", () => {
    const summary = row({ planName: null, merchantName: "_" });
    expect(normalizeMaxTransactionRow(summary)).toBe(summary);
    const blank = row({ planName: "   " });
    expect(normalizeMaxTransactionRow(blank)).toBe(blank);
  });
});

describe("normalizeMaxTransactionsPayload", () => {
  it("normalizes only unknown plan rows and keeps the payload identity when clean", () => {
    const dirty = {
      result: {
        transactions: [row(), row({ planName: "רגילה", merchantName: "" }), null, "plain"],
      },
    };
    const normalized = normalizeMaxTransactionsPayload(dirty) as {
      result: { transactions: Record<string, unknown>[] };
    };
    expect(normalized).not.toBe(dirty);
    expect(normalized.result.transactions[0].planName).toBe("רגילה");
    expect(normalized.result.transactions[1].planName).toBe("רגילה");
    expect(normalized.result.transactions[2]).toBeNull();
    expect(normalized.result.transactions[3]).toBe("plain");

    const clean = { result: { transactions: [row({ planName: "רגילה" })] } };
    expect(normalizeMaxTransactionsPayload(clean)).toBe(clean);
  });

  it("leaves unrelated or malformed payloads unchanged", () => {
    expect(normalizeMaxTransactionsPayload(null)).toBeNull();
    expect(normalizeMaxTransactionsPayload("text")).toBe("text");
    expect(normalizeMaxTransactionsPayload([])).toEqual([]);
    const noResult = { ok: true };
    expect(normalizeMaxTransactionsPayload(noResult)).toBe(noResult);
    const noRows = { result: { transactions: "none" } };
    expect(normalizeMaxTransactionsPayload(noRows)).toBe(noRows);
  });
});

describe("rewriteMaxEvaluateResult", () => {
  it("rewrites the [responseText, status] tuple the library reads from the page", () => {
    const body = JSON.stringify({ result: { transactions: [row()] } });
    const result = rewriteMaxEvaluateResult([body, 200]);
    expect(Array.isArray(result)).toBe(true);
    const [text, status] = result as [string, number];
    expect(status).toBe(200);
    expect(JSON.parse(text).result.transactions[0].planName).toBe("רגילה");
  });

  it("passes through other evaluate results untouched", () => {
    const loginContext = { code: 0, authenticated: false };
    expect(rewriteMaxEvaluateResult(loginContext)).toBe(loginContext);
    const otherTuple = ['{"Result":{"UserCards":{"Cards":[]}}}', 200];
    expect(rewriteMaxEvaluateResult(otherTuple)).toBe(otherTuple);
    const broken = ["{not json transactions", 500];
    expect(rewriteMaxEvaluateResult(broken)).toBe(broken);
    const plain = "transactions";
    expect(rewriteMaxEvaluateResult(plain)).toBe(plain);
    const numericTuple = [1, 2];
    expect(rewriteMaxEvaluateResult(numericTuple)).toBe(numericTuple);
    const direct = { result: { transactions: [row()] } };
    expect(
      (rewriteMaxEvaluateResult(direct) as { result: { transactions: { planName: string }[] } })
        .result.transactions[0].planName,
    ).toBe("רגילה");
  });
});

describe("MAX login failure classifier", () => {
  it("recognizes the login selector fixture and the API login failures", () => {
    expect(
      isMaxLoginFailed("Waiting for selector `.personal-area > a.go-to-personal-area` failed"),
    ).toBe(true);
    expect(isMaxLoginFailed("Max API login bootstrap is unavailable or blocked")).toBe(true);
    expect(isMaxLoginFailed("Max API login request failed (400)")).toBe(true);
    expect(isMaxLoginFailed("Max API login returned a non-JSON response or challenge")).toBe(true);
  });

  it("does not claim unrelated selector or scraper errors", () => {
    expect(isMaxLoginFailed("Waiting for selector `#some-other-button` failed")).toBe(false);
    expect(isMaxLoginFailed("Navigation timeout of 30000 ms exceeded")).toBe(false);
  });
});

describe("prepareMaxPage", () => {
  it("prepares the user agent and rewrites transaction responses from evaluate", async () => {
    const originalResponse = JSON.stringify({ result: { transactions: [row()] } });
    const evaluate = vi.fn().mockResolvedValue([originalResponse, 200]);
    const setUserAgent = vi.fn().mockResolvedValue(undefined);
    const page = {
      browser: () => ({ userAgent: async () => "HeadlessChrome/140.0" }),
      setUserAgent,
      evaluate,
    };

    await prepareMaxPage(page);
    expect(setUserAgent).toHaveBeenCalledWith("Chrome/140.0");

    const callback = () => undefined;
    const result = await page.evaluate(callback, "https://example.test/txns");
    expect(evaluate).toHaveBeenCalledWith(callback, "https://example.test/txns");
    expect(JSON.parse((result as [string, number])[0]).result.transactions[0].planName).toBe(
      "רגילה",
    );
  });

  it("still prepares a page object without evaluate and propagates evaluate failures", async () => {
    const setUserAgent = vi.fn().mockResolvedValue(undefined);
    await prepareMaxPage({
      browser: () => ({ userAgent: async () => "HeadlessChrome/140.0" }),
      setUserAgent,
    });
    expect(setUserAgent).toHaveBeenCalledWith("Chrome/140.0");

    const failure = new Error("evaluate failed");
    const page = {
      browser: () => ({ userAgent: async () => "Chrome/140.0" }),
      setUserAgent: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn().mockRejectedValue(failure),
    };
    await prepareMaxPage(page);
    await expect(page.evaluate(() => undefined)).rejects.toBe(failure);
  });
});
