import { beforeEach, describe, expect, it, vi } from "vitest";

// L1: the One Zero programmatic 2FA flow. The browser scraper is replaced at the package boundary.
const scraper = vi.hoisted(() => ({
  triggerTwoFactorAuth: vi.fn(),
  getLongTermTwoFactorToken: vi.fn(),
  scrape: vi.fn(),
}));
const createScraper = vi.hoisted(() => vi.fn(() => scraper));

vi.mock("israeli-bank-scrapers", () => ({
  CompanyTypes: { oneZero: "oneZero" },
  createScraper,
}));

const { mapAccounts, scrapeOneZeroFirstTime, scrapeOneZeroWithToken } =
  await import("@/server/scrapers/one-zero");

const startDate = new Date("2026-01-01");
const options = {
  email: "user@example.com",
  password: "Summer2024!",
  phoneNumber: "0501234567",
  startDate,
};

const normalTxn = {
  type: "normal",
  identifier: "tx-1",
  date: "2026-01-02",
  processedDate: "2026-01-03",
  originalAmount: -25,
  originalCurrency: "ILS",
  chargedAmount: -25,
  chargedCurrency: "ILS",
  description: "Coffee",
  memo: "morning",
  status: "completed",
};

const installmentTxn = {
  type: "installments",
  identifier: undefined,
  date: "2026-01-04",
  processedDate: "2026-01-05",
  originalAmount: -100,
  originalCurrency: "USD",
  chargedAmount: -370,
  chargedCurrency: undefined,
  description: "Headphones",
  memo: undefined,
  installments: { number: 2, total: 3 },
  status: "pending",
};

beforeEach(() => {
  vi.resetAllMocks();
  createScraper.mockReturnValue(scraper);
});

describe("mapAccounts", () => {
  it("handles a missing account list", () => {
    expect(mapAccounts({ success: true, accounts: undefined } as never)).toEqual([]);
  });

  it("drops the balance when there are no movements and maps every transaction detail", () => {
    const mapped = mapAccounts({
      success: true,
      accounts: [
        {
          accountNumber: "111",
          balance: 999,
          txns: [normalTxn, installmentTxn],
        },
        { accountNumber: "222", balance: 500, txns: [] },
      ],
    } as never);

    expect(mapped).toEqual([
      {
        accountNumber: "111",
        balance: 999,
        transactions: [
          {
            type: "normal",
            identifier: "tx-1",
            date: "2026-01-02",
            processedDate: "2026-01-03",
            originalAmount: -25,
            originalCurrency: "ILS",
            chargedAmount: -25,
            chargedCurrency: "ILS",
            description: "Coffee",
            memo: "morning",
            installments: undefined,
            status: "completed",
          },
          {
            type: "installments",
            identifier: undefined,
            date: "2026-01-04",
            processedDate: "2026-01-05",
            originalAmount: -100,
            originalCurrency: "USD",
            chargedAmount: -370,
            chargedCurrency: undefined,
            description: "Headphones",
            memo: undefined,
            installments: { number: 2, total: 3 },
            status: "pending",
          },
        ],
      },
      {
        accountNumber: "222",
        balance: undefined,
        transactions: [],
      },
    ]);
  });
});

describe("scrapeOneZeroFirstTime", () => {
  it("builds the scraper with the One Zero company id and configured limits", async () => {
    scraper.triggerTwoFactorAuth.mockResolvedValue({ success: false, errorMessage: "no" });

    await scrapeOneZeroFirstTime({ ...options, awaitOtp: vi.fn() });

    expect(createScraper).toHaveBeenCalledWith({
      companyId: "oneZero",
      startDate,
      combineInstallments: false,
      showBrowser: false,
      timeout: 60_000,
    });
  });

  it("returns the 2FA trigger error, or a default when it has none", async () => {
    scraper.triggerTwoFactorAuth.mockResolvedValueOnce({
      success: false,
      errorMessage: "SMS blocked",
    });
    expect(await scrapeOneZeroFirstTime({ ...options, awaitOtp: vi.fn() })).toEqual({
      success: false,
      accounts: [],
      errorMessage: "SMS blocked",
    });

    scraper.triggerTwoFactorAuth.mockResolvedValueOnce({ success: false });
    expect(await scrapeOneZeroFirstTime({ ...options, awaitOtp: vi.fn() })).toEqual({
      success: false,
      accounts: [],
      errorMessage: "Failed to send 2FA code to your phone.",
    });
  });

  it("turns an Error from awaitOtp into its message and never calls the token step", async () => {
    scraper.triggerTwoFactorAuth.mockResolvedValue({ success: true });
    const onOtpSubmitted = vi.fn();
    const result = await scrapeOneZeroFirstTime({
      ...options,
      awaitOtp: () => Promise.reject(new Error("OTP entry was cancelled.")),
      onOtpSubmitted,
    });

    expect(result).toEqual({
      success: false,
      accounts: [],
      errorMessage: "OTP entry was cancelled.",
    });
    expect(onOtpSubmitted).not.toHaveBeenCalled();
    expect(scraper.getLongTermTwoFactorToken).not.toHaveBeenCalled();
  });

  it("uses the generic OTP cancellation message for a non-Error rejection", async () => {
    scraper.triggerTwoFactorAuth.mockResolvedValue({ success: true });
    const result = await scrapeOneZeroFirstTime({
      ...options,
      awaitOtp: () => Promise.reject("user closed the dialog"),
    });

    expect(result).toEqual({
      success: false,
      accounts: [],
      errorMessage: "OTP entry was cancelled.",
    });
  });

  it("notifies the UI after OTP entry and returns the token rejection", async () => {
    scraper.triggerTwoFactorAuth.mockResolvedValue({ success: true });
    scraper.getLongTermTwoFactorToken.mockResolvedValueOnce({
      success: false,
      errorMessage: "wrong code",
    });
    const onOtpSubmitted = vi.fn();

    expect(
      await scrapeOneZeroFirstTime({
        ...options,
        awaitOtp: () => Promise.resolve("123456"),
        onOtpSubmitted,
      }),
    ).toEqual({
      success: false,
      accounts: [],
      errorMessage: "wrong code",
    });
    expect(onOtpSubmitted).toHaveBeenCalledTimes(1);
    expect(scraper.getLongTermTwoFactorToken).toHaveBeenCalledWith("123456");
    expect(scraper.scrape).not.toHaveBeenCalled();
  });

  it("uses the default message when the token step fails without one", async () => {
    scraper.triggerTwoFactorAuth.mockResolvedValue({ success: true });
    scraper.getLongTermTwoFactorToken.mockResolvedValue({ success: false });

    expect(
      await scrapeOneZeroFirstTime({ ...options, awaitOtp: () => Promise.resolve("123456") }),
    ).toEqual({
      success: false,
      accounts: [],
      errorMessage: "The one-time code was rejected by One Zero.",
    });
  });

  it("returns the token even when the scrape after login fails, with its error or a default", async () => {
    scraper.triggerTwoFactorAuth.mockResolvedValue({ success: true });
    scraper.getLongTermTwoFactorToken.mockResolvedValue({
      success: true,
      longTermTwoFactorAuthToken: "long-token",
    });

    scraper.scrape.mockResolvedValueOnce({ success: false, errorMessage: "site changed" });
    expect(
      await scrapeOneZeroFirstTime({ ...options, awaitOtp: () => Promise.resolve("123456") }),
    ).toEqual({
      success: false,
      accounts: [],
      errorMessage: "site changed",
      otpLongTermToken: "long-token",
    });
    expect(scraper.scrape).toHaveBeenCalledWith({
      email: options.email,
      password: options.password,
      otpLongTermToken: "long-token",
    });

    scraper.scrape.mockResolvedValueOnce({ success: false });
    expect(
      await scrapeOneZeroFirstTime({ ...options, awaitOtp: () => Promise.resolve("123456") }),
    ).toEqual({
      success: false,
      accounts: [],
      errorMessage: "Scrape failed after login.",
      otpLongTermToken: "long-token",
    });
  });

  it("returns the mapped accounts and long-term token after the full first-time flow", async () => {
    scraper.triggerTwoFactorAuth.mockResolvedValue({ success: true });
    scraper.getLongTermTwoFactorToken.mockResolvedValue({
      success: true,
      longTermTwoFactorAuthToken: "long-token",
    });
    scraper.scrape.mockResolvedValue({
      success: true,
      accounts: [{ accountNumber: "1", balance: 10, txns: [] }],
    });
    const onOtpSubmitted = vi.fn();

    await expect(
      scrapeOneZeroFirstTime({
        ...options,
        awaitOtp: () => Promise.resolve("123456"),
        onOtpSubmitted,
      }),
    ).resolves.toEqual({
      success: true,
      accounts: [{ accountNumber: "1", balance: undefined, transactions: [] }],
      otpLongTermToken: "long-token",
    });
    expect(onOtpSubmitted).toHaveBeenCalledTimes(1);
    expect(scraper.triggerTwoFactorAuth).toHaveBeenCalledWith(options.phoneNumber);
  });

  it("does not need an onOtpSubmitted callback", async () => {
    scraper.triggerTwoFactorAuth.mockResolvedValue({ success: true });
    scraper.getLongTermTwoFactorToken.mockResolvedValue({
      success: true,
      longTermTwoFactorAuthToken: "t",
    });
    scraper.scrape.mockResolvedValue({ success: true, accounts: [] });

    await expect(
      scrapeOneZeroFirstTime({ ...options, awaitOtp: () => Promise.resolve("1") }),
    ).resolves.toEqual({ success: true, accounts: [], otpLongTermToken: "t" });
  });
});

describe("scrapeOneZeroWithToken", () => {
  const withToken = { ...options, otpLongTermToken: "saved-token" };

  it("reuses the long-term token and maps a successful scrape", async () => {
    scraper.scrape.mockResolvedValue({
      success: true,
      accounts: [{ accountNumber: "1", balance: 5, txns: [normalTxn] }],
    });

    const result = await scrapeOneZeroWithToken(withToken);

    expect(scraper.scrape).toHaveBeenCalledWith({
      email: options.email,
      password: options.password,
      otpLongTermToken: "saved-token",
    });
    expect(result.success).toBe(true);
    expect(result.accounts[0].transactions[0]).toMatchObject({
      identifier: "tx-1",
      status: "completed",
    });
  });

  it("returns a failed scrape with its message, or the default one", async () => {
    scraper.scrape.mockResolvedValueOnce({ success: false, errorMessage: "token expired" });
    expect(await scrapeOneZeroWithToken(withToken)).toEqual({
      success: false,
      accounts: [],
      errorMessage: "token expired",
    });

    scraper.scrape.mockResolvedValueOnce({ success: false });
    expect(await scrapeOneZeroWithToken(withToken)).toEqual({
      success: false,
      accounts: [],
      errorMessage: "Scrape failed.",
    });
  });
});
