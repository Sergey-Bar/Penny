import "server-only";
import { CompanyTypes, createScraper } from "@sergienko4/israeli-bank-scrapers";
import { SYNC_ERRORS, type SyncErrorKey } from "@/lib/sync-errors";
import { toScrapeResult } from "./result";
import type { ScrapeResult } from "./types";

// Never forward a library error, account identifier, phone hint or device token.
function fail(key: SyncErrorKey): ScrapeResult {
  return { success: false, accounts: [], retryable: false, errorMessage: SYNC_ERRORS[key] };
}

// The pinned API-direct connector reports many failures as GENERIC.
// Map only its fixed step names. Never display arbitrary error text or headers.
function loginStep(detail: unknown, prompts: number): SyncErrorKey {
  if (typeof detail === "string") {
    if (
      /^(?:identify|verify|otpInit|otpVerify|step1|arcotid|stepupInit|stepupVerify|arcotidAfter) HTTP 429$/.test(
        detail,
      )
    )
      return "hapoalimLimited";
    if (detail === "otpVerify bank error") return "hapoalimFirstBankError";
    if (detail === "stepupInit bank error") return "hapoalimSecondBankError";
    switch (detail.split(" ", 1)[0]) {
      case "otpVerify":
        return "hapoalimFirstCheck";
      case "step1":
        return "hapoalimSession";
      case "arcotid":
        return "hapoalimDeviceCheck";
      case "stepupInit":
        return "hapoalimSecondRequest";
      case "stepupVerify":
        return "hapoalimDevice";
      case "arcotidAfter":
        return "hapoalimRegistration";
    }
  }
  if (prompts === 1) return "hapoalimAfterFirst";
  if (prompts === 2) return "hapoalimAfterSecond";
  return "hapoalimUnknown";
}

function rejected(
  reason: unknown,
  authenticated: boolean,
  prompts: number,
  detail: unknown,
): ScrapeResult {
  switch (reason) {
    case "WAF_BLOCKED":
      return fail("hapoalimBlockedRequest");
    case "ACCOUNT_BLOCKED":
      return fail("accountBlocked");
    case "CHANGE_PASSWORD":
      return fail("changePassword");
    case "INVALID_PASSWORD":
      return fail("invalidPassword");
    case "INVALID_OTP":
      return fail(prompts === 2 ? "hapoalimDevice" : "hapoalimLogin");
    case "TIMEOUT":
      return fail("timeout");
    case "NETWORK_ERROR":
      return fail("network");
  }
  return fail(authenticated ? "hapoalimRead" : loginStep(detail, prompts));
}

export async function scrapeHapoalimSms(
  credentials: Record<string, string>,
  startDate: Date,
  ask: () => Promise<string>,
  remember?: (token: string) => Promise<void>,
): Promise<ScrapeResult> {
  if (!credentials.userCode || !credentials.password) return fail("hapoalimUnknown");
  let authenticated = false;
  let prompts = 0;
  const retrieve = () => {
    prompts++;
    return ask();
  };
  try {
    const result = await createScraper({
      companyId: CompanyTypes.Hapoalim,
      startDate,
      deadlineMs: 330_000,
      otpTimeoutMs: 125_000,
      otpCodeRetriever: retrieve,
      // Consume only the signal. Do not read or retain the callback payload.
      onAuthFlowComplete: () => {
        authenticated = true;
      },
    }).scrape({
      userCode: credentials.userCode,
      password: credentials.password,
      ...(remember && credentials.otpLongTermToken
        ? { otpLongTermToken: credentials.otpLongTermToken }
        : {}),
      otpCodeRetriever: retrieve,
    });
    if (!result.success)
      return rejected(result.errorType, authenticated, prompts, result.errorMessage);
    // Device enrollment and transaction completeness are separate decisions.
    // Accept only the library's explicit persistent result, never the auth callback payload.
    if (remember && result.persistentOtpToken) await remember(result.persistentOtpToken);
    if (!result.accounts?.length) return fail("hapoalimNoAccounts");
    authenticated = true;
    const mapped = toScrapeResult(result);
    if (mapped.success) return mapped;
    // Use only allowlisted verdicts. Never expose the mapper error, which includes an account ID.
    for (const { windowCoverage: coverage, txns } of result.accounts) {
      if (coverage?.status === "lowerBoundReached") {
        if (
          coverage.caveats.some((c) => c === "paginationStoppedEarly" || c === "walkOrderViolated")
        )
          return fail("hapoalimPages");
        if (
          coverage.caveats.some(
            (c) =>
              c === "extractionShortfall" ||
              c === "declaredRowShortfall" ||
              c === "mappingRejectedRows",
          )
        )
          return fail("hapoalimRows");
      }
      if (txns.length && coverage?.status === "unproven" && coverage.reason === "boundDidNotMove")
        return fail("hapoalimBoundary");
    }
    return fail("hapoalimCoverage");
  } catch {
    return fail(authenticated ? "hapoalimRead" : "hapoalimException");
  }
}
