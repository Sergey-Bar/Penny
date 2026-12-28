export const syntheticFixture = true;
export const CompanyTypes = { Hapoalim: "hapoalim" };
export function createScraper(options) {
  return {
    async scrape(credentials) {
      if (
        options.companyId !== "hapoalim" ||
        credentials.otpCodeRetriever !== options.otpCodeRetriever
      )
        throw Error("Unexpected provider");
      const ok = {
        success: true,
        persistentOtpToken: "must-not-leave-worker",
        accounts: [{ accountNumber: "fixture", txns: [] }],
      };
      if (credentials.userCode === "remember" || credentials.userCode === "remember-gap") {
        if (credentials.otpLongTermToken === "v1.syntheticFirst")
          return { ...ok, persistentOtpToken: "v1.syntheticNext" };
        if (credentials.otpLongTermToken === "v1.syntheticNext")
          return { ...ok, persistentOtpToken: "v1.syntheticNext" };
        if (credentials.otpLongTermToken) throw Error("Unexpected saved state");
        ok.persistentOtpToken = "v1.syntheticFirst";
      }
      if (credentials.userCode === "worker-error") {
        process.exitCode = 1;
        return ok;
      }
      if (credentials.userCode === "no-challenge") return ok;
      const first = await options.otpCodeRetriever("ignored");
      if (first !== "001234") throw Error("synthetic rejection: " + first);
      const failures = new Map([
        ["first-check", "otpVerify HTTP 503"],
        ["first-bank", "otpVerify bank error"],
        ["session", "step1 HTTP 403"],
        ["device-check", "arcotid private-fixture"],
        ["second-init", "stepupInit private-fixture"],
        ["second-bank", "stepupInit bank error"],
        ["limited", "stepupInit HTTP 429"],
        ["unmapped", "private-fixture otpVerify bank error"],
      ]);
      if (failures.has(credentials.userCode))
        return {
          success: false,
          errorType: "GENERIC",
          errorMessage: failures.get(credentials.userCode),
        };
      if (credentials.userCode === "blocked-request")
        return { success: false, errorType: "WAF_BLOCKED", errorMessage: "private-fixture" };
      if (credentials.userCode === "one-challenge") return ok;
      const second = await credentials.otpCodeRetriever("ignored");
      if (second !== "009876")
        return {
          success: false,
          errorType: "INVALID_OTP",
          errorMessage: "synthetic rejection: " + second,
        };
      if (credentials.userCode === "registration")
        return { success: false, errorType: "GENERIC", errorMessage: "arcotidAfter bank error" };
      if (credentials.userCode === "unknown-second")
        return { success: false, errorType: "GENERIC", errorMessage: "private-fixture" };
      options.onAuthFlowComplete({ longTermToken: "private-fixture", bearer: "private-fixture" });
      const coverage = new Map([
        ["quiet", { status: "unproven", reason: "boundDidNotMove" }],
        ["remember-gap", { status: "unproven", reason: "boundDidNotMove" }],
        ["pages", { status: "lowerBoundReached", caveats: ["paginationStoppedEarly"] }],
        ["rows", { status: "lowerBoundReached", caveats: ["mappingRejectedRows"] }],
      ]).get(credentials.userCode);
      if (coverage)
        return {
          ...ok,
          accounts: [
            ...ok.accounts,
            {
              accountNumber: "private-fixture",
              windowCoverage: coverage,
              txns: [{ description: "private-fixture" }],
            },
          ],
        };
      if (credentials.userCode === "no-accounts") return { ...ok, accounts: [] };
      if (credentials.userCode === "read-error")
        return { success: false, errorType: "GENERIC", errorMessage: "private-fixture" };
      if (
        credentials.userCode === "short-coverage" &&
        Date.now() - options.startDate.getTime() > 10 * 86400000
      )
        return {
          ...ok,
          accounts: [
            {
              accountNumber: "private-fixture",
              windowCoverage: { status: "unproven" },
              txns: [{ description: "private-fixture" }],
            },
          ],
        };
      if (credentials.userCode === "unexpected-third") await options.otpCodeRetriever();
      return ok;
    },
  };
}
