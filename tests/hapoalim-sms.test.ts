import path from "node:path";
import { SYNC_ERRORS } from "@/lib/sync-errors";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { GET, POST } from "@/app/api/sync/otp/route";
import { POST as testBank } from "@/app/api/setup/bank/test/route";
import { runScrapeForProvider } from "@/server/sync/orchestrator";
import { hapoalimChannel, pendingHapoalimSms, usesHapoalimSms } from "@/server/sync/hapoalim-sms";

const state = vi.hoisted(() => ({ user: 1, admin: true }));
vi.mock("@/server/lib/user-access", () => ({
  accessEnabled: () => true,
  currentUser: vi.fn(() => ({ id: state.user, isAdmin: state.admin })),
}));
vi.mock("@/server/lib/workspace-context", () => ({
  getWorkspaceIdFromRequest: (r: Request) => Number(r.headers.get("x-workspace-id")),
}));
vi.mock("@/server/demo/guard", () => ({
  demoBlockedResponse: () => null,
  demoWorkspaceBlockedResponse: () => null,
}));
vi.mock("@/server/sync/lock", () => ({ tryAcquireSync: () => () => {} }));
vi.mock("@/server/lib/credential-access", () => ({
  visibleCredentialMeta: () => ({ provider: "hapoalim" }),
}));
vi.mock("@/server/db/queries/bank-credentials", () => ({
  getBankCredentials: () => savedLogin,
  getRequiresManualTwoFactor: () => true,
}));
vi.mock("@/server/db/queries/settings", () => ({ getWorkspaceSetting: () => null }));

function request(body?: unknown, tab = "a", ws = 1, signal?: AbortSignal) {
  return new Request("http://localhost/api/sync/otp", {
    method: body ? "POST" : "GET",
    signal,
    headers: {
      "content-type": "application/json",
      "x-workspace-id": String(ws),
      "x-penny-otp-tab": tab.repeat(32),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
const setup = {
  provider: "hapoalim",
  requiresManualTwoFactor: true,
  credentials: { userCode: "fixture", password: "synthetic" },
};
let savedLogin = setup.credentials;
async function prompt(step: number) {
  let id = "";
  await vi.waitFor(
    async () => {
      const body = await (await GET(request())).json();
      expect(body.hapoalim?.step).toBe(step);
      id = body.hapoalim.id;
    },
    { timeout: 6000 },
  );
  return id;
}
beforeEach(() => {
  savedLogin = setup.credentials;
  state.user = 1;
  state.admin = true;
  vi.stubEnv("PENNY_HAPOALIM_SMS", "1");
  vi.stubEnv("PENNY_SCRAPER_ISOLATION", "required");
  vi.stubEnv("PENNY_SCRAPER_TIMEOUT_MS", "9000");
  vi.stubEnv("PENNY_SCRAPER_WORKER", path.resolve("tests/fixtures/hapoalim-sms-worker.mjs"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("Hapoalim SMS", () => {
  it.each([
    ["no-challenge", 0],
    ["one-challenge", 1],
    ["unexpected-third", 3],
  ] as const)(
    "asks only on demand, with a two-prompt limit (%s)",
    async (userCode, count) => {
      const result = testBank(
        request({ ...setup, credentials: { ...setup.credentials, userCode } }),
      );
      if (count > 0) await POST(request({ challengeId: await prompt(1), code: "001234" }));
      if (count > 1) await POST(request({ challengeId: await prompt(2), code: "009876" }));
      expect((await (await result).json()).success).toBe(count <= 2);
      expect(pendingHapoalimSms(request(), 1)).toBeUndefined();
    },
    12000,
  );
  it.each([
    ["first-check", "hapoalimFirstCheck"],
    ["first-bank", "hapoalimFirstBankError"],
    ["session", "hapoalimSession"],
    ["device-check", "hapoalimDeviceCheck"],
    ["second-init", "hapoalimSecondRequest"],
    ["second-bank", "hapoalimSecondBankError"],
    ["limited", "hapoalimLimited"],
    ["unmapped", "hapoalimAfterFirst"],
    ["blocked-request", "hapoalimBlockedRequest"],
  ] as const)(
    "only exposes a safe stage after the first prompt (%s)",
    async (userCode, key) => {
      const pending = testBank(
        request({ ...setup, credentials: { ...setup.credentials, userCode } }),
      );
      await POST(request({ challengeId: await prompt(1), code: "001234" }));
      expect(await (await pending).json()).toEqual({ success: false, message: SYNC_ERRORS[key] });
      expect(pendingHapoalimSms(request(), 1)).toBeUndefined();
    },
    12000,
  );
  it.each([
    ["fixture", "001234", "hapoalimDevice"],
    ["registration", "009876", "hapoalimRegistration"],
    ["unknown-second", "009876", "hapoalimAfterSecond"],
    ["read-error", "009876", "hapoalimRead"],
    ["no-accounts", "009876", "hapoalimNoAccounts"],
    ["short-coverage", "009876", "hapoalimCoverage"],
    ["quiet", "009876", "hapoalimBoundary"],
    ["pages", "009876", "hapoalimPages"],
    ["rows", "009876", "hapoalimRows"],
  ] as const)(
    "reports a safe sync failure for %s",
    async (userCode, second, key) => {
      const credentials = { ...setup.credentials, userCode };
      async function answerBoth() {
        for (const [i, code] of ["001234", second].entries()) {
          const challengeId = await prompt(i + 1);
          expect((await POST(request({ challengeId, code }))).ok).toBe(true);
        }
      }
      if (userCode === "short-coverage") {
        const check = testBank(request({ ...setup, credentials }));
        await answerBoth();
        expect((await (await check).json()).success).toBe(true);
      }
      savedLogin = credentials;
      const pending = runScrapeForProvider({
        workspaceId: 1,
        workspaceName: "Test",
        credentialId: 5,
        provider: "hapoalim",
        credentials,
        startDate: new Date(Date.now() - 90 * 86400000),
        syncRunId: 1,
        manualTwoFactor: true,
        send: vi.fn(),
        interactiveRequest: request(),
      });
      await answerBoth();
      expect(await pending).toEqual({
        success: false,
        accounts: [],
        errorMessage: SYNC_ERRORS[key],
        retryable: false,
      });
    },
    16000,
  );
  it("uses separate one-shot challenges for testing a new login in the real worker", async () => {
    const pending = testBank(request(setup));
    const id = await prompt(1);
    const answer = { challengeId: id, code: "001234" };
    expect((await (await GET(request(undefined, "b"))).json()).hapoalim).toBeUndefined();
    expect((await POST(request(answer, "b"))).status).toBe(410);
    expect((await POST(request(answer, "a", 2))).status).toBe(410);
    state.user = 2;
    expect((await POST(request(answer))).status).toBe(410);
    state.user = 1;
    state.admin = false;
    expect((await POST(request(answer))).status).toBe(410);
    state.admin = true;
    expect((await POST(request({ ...answer, code: "invalid" }))).status).toBe(400);
    expect((await POST(request({ ...answer, code: "123456789" }))).status).toBe(400);
    expect((await POST(request(answer))).ok).toBe(true);
    const second = await prompt(2);
    expect(second).not.toBe(id);
    expect((await POST(request(answer))).status).toBe(410);
    expect((await POST(request({ challengeId: second, code: "009876" }))).ok).toBe(true);
    expect(await (await pending).json()).toEqual({
      success: true,
      message: "Connection successful",
      accountsFound: 1,
    });
    expect(pendingHapoalimSms(request(), 1)).toBeUndefined();
  }, 12000);
  it("uses the saved connection flag and drops device tokens after a successful manual sync", async () => {
    const check = testBank(request({ credentialId: 5 }));
    const first = await prompt(1);
    await POST(request({ challengeId: first, cancel: true }));
    expect((await (await check).json()).success).toBe(false);
    const sync = runScrapeForProvider({
      workspaceId: 1,
      workspaceName: "Test",
      credentialId: 5,
      provider: "hapoalim",
      credentials: setup.credentials,
      startDate: new Date(),
      syncRunId: 1,
      manualTwoFactor: true,
      send: vi.fn(),
      interactiveRequest: request(),
    });
    await POST(request({ challengeId: await prompt(1), code: "001234" }));
    await POST(request({ challengeId: await prompt(2), code: "009876" }));
    expect(await sync).toEqual({
      success: true,
      accounts: [{ accountNumber: "fixture", transactions: [] }],
    });
  }, 15000);
  it("cancels the isolated manual sync without a browser retry", async () => {
    const send = vi.fn();
    const pending = runScrapeForProvider({
      workspaceId: 1,
      workspaceName: "Test",
      credentialId: 1,
      provider: "hapoalim",
      credentials: setup.credentials,
      startDate: new Date(),
      syncRunId: 1,
      manualTwoFactor: true,
      send,
      interactiveRequest: request(),
    });
    const challengeId = await prompt(1);
    expect((await POST(request({ challengeId, cancel: true }))).ok).toBe(true);
    expect(await pending).toMatchObject({ success: false, retryable: false, accounts: [] });
    expect(send).not.toHaveBeenCalled();
    expect(pendingHapoalimSms(request(), 1)).toBeUndefined();
  }, 12000);
  it("never returns a rejected code or raw connector error", async () => {
    const pending = testBank(request(setup));
    const challengeId = await prompt(1);
    await POST(request({ challengeId, code: "778899" }));
    const result = await (await pending).json();
    expect(result).toEqual({ success: false, message: SYNC_ERRORS.hapoalimException });
    expect(JSON.stringify(result)).not.toMatch(/778899|synthetic rejection/);
  }, 12000);
  it("times out and removes pending challenges when the client disconnects", async () => {
    vi.useFakeTimers();
    const abort = new AbortController();
    const channel = hapoalimChannel(request(undefined, "a", 1, abort.signal), 1)!;
    const missed = expect(channel.ask(1, new AbortController().signal)).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(120001);
    await missed;
    expect(pendingHapoalimSms(request(), 1)).toBeUndefined();
    const stopped = expect(channel.ask(2, new AbortController().signal)).rejects.toThrow();
    abort.abort();
    await stopped;
    expect(pendingHapoalimSms(request(), 1)).toBeUndefined();
  });
  it("requires explicit opt-in and never falls back in process", async () => {
    expect(usesHapoalimSms("hapoalim", false)).toBe(false);
    expect(usesHapoalimSms("cal", true)).toBe(false);
    expect((await testBank(request(setup, ""))).status).toBe(400);
    vi.stubEnv("PENNY_SCRAPER_ISOLATION", "off");
    expect((await (await testBank(request(setup))).json()).success).toBe(false);
    vi.stubEnv("PENNY_HAPOALIM_SMS", "");
    expect(usesHapoalimSms("hapoalim", true)).toBe(false);
  });
});

it("discards a success reply from a worker that exits with an error", async () => {
  const result = await testBank(
    request({ ...setup, credentials: { ...setup.credentials, userCode: "worker-error" } }),
  );
  expect((await result.json()).success).toBe(false);
});

it("ends the pending request immediately if access cannot be verified", async () => {
  const { currentUser } = await import("@/server/lib/user-access");
  const channel = hapoalimChannel(request(), 1)!;
  const pending = channel.ask(1, new AbortController().signal);
  const id = pendingHapoalimSms(request(), 1)!.id;
  vi.mocked(currentUser)
    .mockImplementationOnce(() => ({ id: 1, isAdmin: true }) as ReturnType<typeof currentUser>)
    .mockImplementationOnce(() => {
      throw new Error("access unavailable");
    });
  expect((await POST(request({ challengeId: id, code: "001234" }))).status).toBe(410);
  await expect(pending).rejects.toThrow("Verification cancelled");
});
