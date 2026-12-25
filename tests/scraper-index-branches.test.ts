import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  scrape: vi.fn(),
  forkScrape: vi.fn(),
  createScraper: vi.fn(),
  createForkScraper: vi.fn(),
  getWorkspaceSetting: vi.fn(),
  needsSiteIsolationDisabled: vi.fn(),
  usesScraperFork: vi.fn(),
  scrapeHapoalimSecurities: vi.fn(),
  logError: vi.fn(),
  preparePage: vi.fn(),
  fetchData: vi.fn(),
  env: { noSandbox: undefined as string | undefined },
}));

vi.mock("israeli-bank-scrapers", () => ({
  CompanyTypes: new Proxy({}, { get: (_target, key) => `bank.${String(key)}` }),
  createScraper: h.createScraper,
}));

vi.mock("@sergienko4/israeli-bank-scrapers", () => ({
  CompanyTypes: { Isracard: "fork.isracard", Max: "fork.max" },
  createScraper: h.createForkScraper,
}));

vi.mock("@/server/db/queries/settings", () => ({
  getWorkspaceSetting: h.getWorkspaceSetting,
}));

vi.mock("@/server/scrapers/select", () => ({
  needsSiteIsolationDisabled: h.needsSiteIsolationDisabled,
  usesScraperFork: h.usesScraperFork,
}));

vi.mock("@/server/scrapers/user-agent", () => ({ preparePage: h.preparePage }));

vi.mock("@/server/scrapers/hapoalim-securities", () => ({
  scrapeHapoalimSecurities: h.scrapeHapoalimSecurities,
}));

vi.mock("@/server/lib/log", () => ({ logError: h.logError }));

vi.mock("@/lib/legacy-names", () => ({
  pennyEnv: (key: string) =>
    key === "DISABLE_CHROMIUM_SANDBOX" ? h.env.noSandbox : process.env[key],
}));

import { sanitizeScrapeError, scrapeBank } from "@/server/scrapers/index";

const date = new Date("2026-08-01T00:00:00.000Z");

const okRaw = (accounts: unknown[] = [{ accountNumber: "1", txns: [] }]) => ({
  success: true,
  accounts,
});

const failure = (errorType?: string, errorMessage?: string) => ({
  success: false,
  ...(errorType === undefined ? {} : { errorType }),
  ...(errorMessage === undefined ? {} : { errorMessage }),
});

describe("scrapeBank branch coverage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.env.noSandbox = undefined;
    delete process.env.HTTPS_PROXY;
    delete process.env.https_proxy;

    h.getWorkspaceSetting.mockReturnValue(null);
    h.needsSiteIsolationDisabled.mockReturnValue(false);
    h.usesScraperFork.mockReturnValue(false);
    h.createScraper.mockImplementation(() => ({ scrape: h.scrape }));
    h.createForkScraper.mockImplementation(() => ({ scrape: h.forkScrape }));
    h.scrape.mockResolvedValue(okRaw());
    h.forkScrape.mockResolvedValue(okRaw());

    const realSetTimeout = globalThis.setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: () => void, ms?: number) => {
      if (ms === 2000 || ms === 4000) {
        fn();
        return 0 as unknown as ReturnType<typeof setTimeout>;
      }
      return realSetTimeout(fn, ms);
    }) as unknown as typeof setTimeout);

    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns an unknown-error message for non-Error values and ignores short secrets", () => {
    expect(sanitizeScrapeError("plain failure", { password: "abc" })).toBe(
      "An unknown error occurred during scraping",
    );
    expect(sanitizeScrapeError(new Error("bad password"), { password: "abc" })).toContain(
      "bad password",
    );
  });

  it("closes the browser and does not log in again after a cancel", async () => {
    const terminate = vi.fn().mockResolvedValue(undefined);
    const controller = new AbortController();
    h.createScraper.mockImplementation(() => ({ scrape: h.scrape, terminate }));
    h.scrape.mockImplementation(async () => {
      controller.abort();
      return failure("NETWORK_ERROR", "reset");
    });
    const run = () => scrapeBank(1, "leumi", {}, date, { signal: controller.signal });
    expect(await run()).toMatchObject({ success: false, errorMessage: "Scrape cancelled" });
    expect(terminate).toHaveBeenCalledWith(false);
    expect(await run()).toMatchObject({ errorMessage: "Scrape cancelled" });
    expect(h.scrape).toHaveBeenCalledTimes(1);
  });

  it("stops waiting for the retry when the cancel comes between attempts", async () => {
    vi.mocked(globalThis.setTimeout).mockRestore();
    const controller = new AbortController();
    h.scrape.mockImplementation(async () => {
      setTimeout(() => controller.abort(), 30);
      return failure("NETWORK_ERROR", "reset");
    });
    const result = await scrapeBank(1, "leumi", {}, date, { signal: controller.signal });
    expect(result.errorMessage).toBe("Scrape cancelled");
    expect(h.scrape).toHaveBeenCalledTimes(1);
  });

  it("still retries a network failure when nothing was cancelled", async () => {
    vi.mocked(globalThis.setTimeout).mockRestore();
    h.scrape.mockResolvedValueOnce(failure("NETWORK_ERROR", "reset"));
    const { signal } = new AbortController();
    expect((await scrapeBank(1, "leumi", {}, date, { signal })).success).toBe(true);
    expect(h.scrape).toHaveBeenCalledTimes(2);
  });

  it("rejects a provider that is not in the provider map without creating a scraper", async () => {
    const result = await scrapeBank(1, "not-a-bank" as never, {}, date);
    expect(result).toEqual({
      success: false,
      accounts: [],
      errorMessage: "Unsupported provider: not-a-bank",
    });
    expect(h.createScraper).not.toHaveBeenCalled();
    expect(h.createForkScraper).not.toHaveBeenCalled();
  });

  it("maps a successful scrape, passes the safe browser options and logs the counts", async () => {
    const result = await scrapeBank(1, "leumi", { username: "u" }, date);

    expect(result.success).toBe(true);
    expect(result.accounts).toEqual([{ accountNumber: "1", balance: undefined, transactions: [] }]);

    const options = h.createScraper.mock.calls[0][0] as {
      showBrowser: boolean;
      combineInstallments: boolean;
      verbose: boolean;
      timeout: number;
      args: string[];
      preparePage: unknown;
    };
    expect(options.showBrowser).toBe(false);
    expect(options.combineInstallments).toBe(false);
    expect(options.verbose).toBe(false);
    expect(options.timeout).toBe(60_000);
    expect(options.args).toEqual(["--disable-blink-features=AutomationControlled"]);
    expect(options.preparePage).toBe(h.preparePage);
    expect(vi.mocked(console.log).mock.calls.flat().join(" ")).toContain(
      "success: 1 account(s), 0 transaction(s)",
    );
  });

  it("adds the site-isolation, sandbox and proxy chromium flags", async () => {
    h.needsSiteIsolationDisabled.mockReturnValue(true);
    h.env.noSandbox = "1";
    process.env.HTTPS_PROXY = "http://proxy.local:8080";

    await scrapeBank(1, "cal", {}, date);

    const args = (h.createScraper.mock.calls[0][0] as { args: string[] }).args;
    expect(args).toContain("--disable-features=IsolateOrigins,site-per-process");
    expect(args).toContain("--no-sandbox");
    expect(args).toContain("--proxy-server=http://proxy.local:8080");
  });

  it("falls back to the lowercase https_proxy variable", async () => {
    process.env.https_proxy = "http://lower.local:3128";
    await scrapeBank(1, "leumi", {}, date);
    expect((h.createScraper.mock.calls[0][0] as { args: string[] }).args).toContain(
      "--proxy-server=http://lower.local:3128",
    );
  });

  it("shows the browser when the workspace setting asks for it", async () => {
    await scrapeBank(1, "leumi", {}, date, { workspaceShowBrowser: true });
    expect((h.createScraper.mock.calls[0][0] as { showBrowser: boolean }).showBrowser).toBe(true);
  });

  it("lets manualTwoFactor override the workspace setting", async () => {
    await scrapeBank(1, "leumi", {}, date, { manualTwoFactor: true });
    expect((h.createScraper.mock.calls[0][0] as { showBrowser: boolean }).showBrowser).toBe(true);
  });

  it("uses the browserless fork for Isracard, warns when a browser was requested, and skips createScraper", async () => {
    h.usesScraperFork.mockReturnValue(true);

    const result = await scrapeBank(1, "isracard", { username: "u" }, date, {
      workspaceShowBrowser: true,
    });

    expect(result.success).toBe(true);
    expect(h.createScraper).not.toHaveBeenCalled();
    expect(h.createForkScraper).toHaveBeenCalledWith({
      companyId: "fork.isracard",
      startDate: date,
      deadlineMs: 60_000,
    });
    expect(h.forkScrape).toHaveBeenCalledWith({ username: "u" });
    expect(vi.mocked(console.warn).mock.calls.flat().join(" ")).toContain("browserless fork");
  });

  it("selects the Max company on the fork and stays quiet without showBrowser", async () => {
    h.usesScraperFork.mockReturnValue(true);
    await scrapeBank(1, "max", {}, date, { manualTwoFactor: false });
    expect((h.createForkScraper.mock.calls[0][0] as { companyId: string }).companyId).toBe(
      "fork.max",
    );
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("captures Hapoalim securities through the wrapped fetchData", async () => {
    h.createScraper.mockImplementationOnce(() => {
      const scraper = {
        page: { marker: "page" },
        fetchData: h.fetchData,
        scrape: () => scraper.fetchData(),
      };
      return scraper;
    });
    h.fetchData.mockResolvedValue(okRaw());
    const security = {
      accountNumber: "1",
      equityNumber: "e",
      name: "fund",
      type: "fund",
      currency: "ILS",
      symbol: null,
      quantity: 1,
      value: 10,
      valueIls: 10,
      costBasis: null,
    };
    h.scrapeHapoalimSecurities.mockResolvedValue({
      securities: [security],
      accountNumbers: ["1"],
    });

    const result = await scrapeBank(1, "hapoalim", { userCode: "u" }, date);

    expect(result.securities).toEqual([security]);
    expect(result.securitiesAccounts).toEqual(["1"]);
    expect(h.fetchData).toHaveBeenCalledTimes(1);
    expect(h.scrapeHapoalimSecurities).toHaveBeenCalledWith({ marker: "page" });
  });

  it("skips the securities capture when the scrape has no page or failed", async () => {
    h.createScraper.mockImplementationOnce(() => ({
      fetchData: h.fetchData,
      scrape: () => h.fetchData(),
    }));
    h.fetchData.mockResolvedValue(okRaw());
    const result = await scrapeBank(1, "hapoalim", {}, date);
    expect(result.securities).toBeUndefined();
    expect(h.scrapeHapoalimSecurities).not.toHaveBeenCalled();

    h.createScraper.mockImplementationOnce(() => ({
      page: {},
      fetchData: h.fetchData,
      scrape: () => h.fetchData(),
    }));
    h.fetchData.mockResolvedValue(failure("GENERIC", "down"));
    await scrapeBank(1, "hapoalim", {}, date);
    expect(h.scrapeHapoalimSecurities).not.toHaveBeenCalled();
  });

  it("does not attach securities when the capture returns null", async () => {
    h.createScraper.mockImplementationOnce(() => {
      const scraper = { page: {}, fetchData: h.fetchData, scrape: () => scraper.fetchData() };
      return scraper;
    });
    h.fetchData.mockResolvedValue(okRaw());
    h.scrapeHapoalimSecurities.mockResolvedValue(null);

    const result = await scrapeBank(1, "hapoalim", {}, date);
    expect(result.success).toBe(true);
    expect(result.securities).toBeUndefined();
    expect(result.securitiesAccounts).toBeUndefined();
  });

  it("retries a reported network error once and keeps the friendly detail", async () => {
    h.scrape.mockResolvedValue(failure("NETWORK_ERROR", "socket hang up"));

    const result = await scrapeBank(1, "isracard", { password: "Summer2024!" }, date);

    expect(h.scrape).toHaveBeenCalledTimes(2);
    expect(result.success).toBe(false);
    expect(result.retryable).toBe(true);
    expect(result.errorMessage).toContain("Network error");
    expect(result.errorMessage).toContain("(socket hang up)");
    expect(h.logError).toHaveBeenCalled();
  });

  it("recovers when a reported retryable failure clears on the second attempt", async () => {
    h.scrape
      .mockResolvedValueOnce(failure("NETWORK_ERROR", "reset"))
      .mockResolvedValueOnce(okRaw());

    const result = await scrapeBank(1, "isracard", {}, date);

    expect(result.success).toBe(true);
    expect(h.scrape).toHaveBeenCalledTimes(2);
  });

  it("maps a bot-protection result without retrying and uses the error type as detail", async () => {
    h.scrape.mockResolvedValue(failure("WAF_BLOCKED"));

    const result = await scrapeBank(1, "isracard", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(1);
    expect(result.retryable).toBe(false);
    expect(result.errorMessage).toContain("bot protection");
    expect(result.errorMessage).toContain("(WAF_BLOCKED)");
  });

  it("maps a generic result to the platform-specific unexpected copy", async () => {
    h.scrape.mockResolvedValue(failure("GENERIC"));

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(result.success).toBe(false);
    expect(result.errorMessage).toMatch(/unexpectedly/);
    expect(result.errorMessage).toContain("(GENERIC)");
  });

  it("falls back to GENERIC when the scraper omits errorType", async () => {
    h.scrape.mockResolvedValue({ success: false });

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(result.errorMessage).toMatch(/unexpectedly/);
    expect(result.errorMessage).toContain("(GENERIC)");
  });

  it("surfaces an unmapped error type as a raw scraper failure", async () => {
    h.scrape.mockResolvedValue(failure("SOMETHING_NEW", "fresh detail"));

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(result.success).toBe(false);
    expect(result.errorMessage).toBe("Scraping failed: fresh detail");
    expect(result.retryable).toBe(false);
  });

  it("redacts an echoed credential from a failed result and its log", async () => {
    h.scrape.mockResolvedValue(
      failure("INVALID_PASSWORD", "login failed for 12345678/Summer2024!"),
    );

    const result = await scrapeBank(
      1,
      "isracard",
      { username: "12345678", password: "Summer2024!" },
      date,
    );

    expect(result.errorMessage).not.toContain("Summer2024!");
    expect(result.errorMessage).not.toContain("12345678");
    expect(result.errorMessage).toContain("[redacted]");
    expect(JSON.stringify(h.logError.mock.calls)).not.toContain("Summer2024!");
  });

  it("classifies a thrown bot-protection block and does not retry", async () => {
    h.scrape.mockRejectedValue(new Error("Block Automation from Cloudflare captcha"));

    const result = await scrapeBank(1, "isracard", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(1);
    expect(result.retryable).toBe(false);
    expect(result.errorMessage).toContain("bot protection");
    expect(result.errorMessage).toContain("Block Automation from Cloudflare captcha");
  });

  it("classifies the Isracard ValidateIdData failure as an ID mismatch", async () => {
    h.scrape.mockRejectedValue(new Error("request failed reqName=ValidateIdData"));

    const result = await scrapeBank(1, "isracard", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(1);
    expect(result.errorMessage).toContain("Isracard rejected");
    expect(result.errorMessage).toContain("reqName=ValidateIdData");
  });

  it("treats an unexpected end of JSON as a retryable empty response", async () => {
    h.scrape.mockRejectedValue(new Error("Unexpected end of JSON input"));

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(2);
    expect(result.retryable).toBe(true);
    expect(result.errorMessage).toContain("empty response");
  });

  it("treats a fetchPostWithinPage parse error as a retryable empty response", async () => {
    h.scrape.mockRejectedValue(new Error("fetchPostWithinPage parse error"));

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(2);
    expect(result.retryable).toBe(true);
    expect(result.errorMessage).toContain("empty response");
  });

  it("retries a thrown net::ERR network failure", async () => {
    h.scrape.mockRejectedValue(new Error("net::ERR_CONNECTION_RESET at login"));

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(2);
    expect(result.retryable).toBe(true);
    expect(result.errorMessage).toContain("Network error reaching the bank");
  });

  it("retries a thrown ECONNRESET", async () => {
    h.scrape.mockRejectedValue(new Error("read ECONNRESET"));

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(2);
    expect(result.retryable).toBe(true);
    expect(result.errorMessage).toContain("Network error");
  });

  it("retries a navigation timeout with the slow-site copy", async () => {
    h.scrape.mockRejectedValue(new Error("Navigation timeout of 30000 ms exceeded"));

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(2);
    expect(result.retryable).toBe(true);
    expect(result.errorMessage).toContain("took too long");
  });

  it("retries a TimeoutError with the slow-site copy", async () => {
    h.scrape.mockRejectedValue(new Error("TimeoutError: waiting for selector"));

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(2);
    expect(result.retryable).toBe(true);
    expect(result.errorMessage).toContain("took too long");
  });

  it("recovers when a thrown network failure clears on the second attempt", async () => {
    h.scrape.mockRejectedValueOnce(new Error("ECONNREFUSED")).mockResolvedValueOnce(okRaw());

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(result.success).toBe(true);
    expect(h.scrape).toHaveBeenCalledTimes(2);
  });

  it("handles a non-Error rejection without retrying", async () => {
    h.scrape.mockRejectedValue("browser crashed");

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(1);
    expect(result.retryable).toBe(false);
    expect(result.errorMessage).toBe("An unknown error occurred during scraping");
    expect(h.logError).toHaveBeenCalledTimes(1);
  });

  it("keeps an unknown thrown Error detail and does not retry", async () => {
    h.scrape.mockRejectedValue(new Error("the page structure changed"));

    const result = await scrapeBank(1, "leumi", {}, date);

    expect(h.scrape).toHaveBeenCalledTimes(1);
    expect(result.retryable).toBe(false);
    expect(result.errorMessage).toBe("the page structure changed");
  });

  it("wraps the MAX page evaluate hook and classifies the login selector fixture", async () => {
    await scrapeBank(1, "max", {}, date);
    const options = h.createScraper.mock.calls[0][0] as {
      preparePage: (page: unknown) => Promise<void>;
    };
    expect(options.preparePage).not.toBe(h.preparePage);

    const page = {
      browser: () => ({ userAgent: async () => "Chrome/140.0" }),
      setUserAgent: () => Promise.resolve(),
      evaluate: async () => [
        JSON.stringify({
          result: { transactions: [{ planName: "העברה לסל מצטבר", planTypeId: 5 }] },
        }),
        200,
      ],
    };
    await options.preparePage(page);
    const [text] = (await page.evaluate()) as [string, number];
    expect(JSON.parse(text).result.transactions[0].planName).toBe("רגילה");

    h.scrape.mockClear();
    h.scrape.mockRejectedValue(
      new Error("Waiting for selector `.personal-area > a.go-to-personal-area` failed"),
    );
    const result = await scrapeBank(1, "max", {}, date);
    expect(h.scrape).toHaveBeenCalledTimes(1);
    expect(result.errorMessage).toContain("Max did not finish the sign-in step");
  });
});
