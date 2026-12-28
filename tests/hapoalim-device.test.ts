// Real encrypted fixture store, real isolated worker and a synthetic provider only.
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import path from "node:path";
import { GET, PATCH } from "@/app/api/integrations/[id]/route";
import { POST as save } from "@/app/api/setup/bank/route";
import { POST as testLogin } from "@/app/api/setup/bank/test/route";
import { runScrapeForProvider } from "@/server/sync/orchestrator";
import { pendingHapoalimSms, answerHapoalimSms, hapoalimChannel } from "@/server/sync/hapoalim-sms";
import { createWorkspace } from "@/server/db/queries/workspaces";
import {
  getBankCredentials,
  saveBankCredentials,
  setCredentialShare,
  setHapoalimDevice,
  deleteBankCredentials,
} from "@/server/db/queries/bank-credentials";

const session = vi.hoisted(() => ({ id: 1, isAdmin: true }));
vi.mock("@/server/lib/user-access", () => ({
  accessEnabled: () => true,
  currentUser: () => session,
}));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));
vi.mock("@/server/sync/lock", () => ({ tryAcquireSync: () => () => {} }));
const request = (body?: unknown) =>
  new Request("http://localhost/api/integrations/1", {
    method: body ? "POST" : "GET",
    headers: { "x-penny-otp-tab": "a".repeat(32), "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const context = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
const toggle = (id: number, enabled: boolean) =>
  PATCH(request({ rememberHapoalimDevice: enabled }), context(id));
const scheduleConsent = (id: number, enabled: boolean) =>
  PATCH(request({ scheduleHapoalim: enabled }), context(id));
const creds = (id: number) => getBankCredentials(1, id)!;
const add = (name = "remember", ws = 1) =>
  saveBankCredentials(
    ws,
    "hapoalim",
    { userCode: name, password: "synthetic" },
    { requiresManualTwoFactor: true },
  );
async function answer(step: number) {
  let id = "";
  await vi.waitFor(
    () => {
      const item = pendingHapoalimSms(request(), 1);
      expect(item?.step).toBe(step);
      id = item!.id;
    },
    { timeout: 4000 },
  );
  expect(answerHapoalimSms(request(), 1, id, step === 1 ? "001234" : "009876")).toBe(true);
}
beforeEach(() => {
  session.id = 1;
  session.isAdmin = true;
  vi.stubEnv("PENNY_HAPOALIM_SMS", "1");
  vi.stubEnv("PENNY_SCRAPER_ISOLATION", "required");
  vi.stubEnv("PENNY_SCRAPER_TIMEOUT_MS", "7000");
  vi.stubEnv("PENNY_SCRAPER_WORKER", path.resolve("tests/fixtures/hapoalim-sms-worker.mjs"));
});
afterEach(() => {
  vi.unstubAllEnvs();
});

it.each(["remember", "remember-gap"])(
  "enrolls after two challenges, rotates on the next manual sync and supports removal (%s)",
  async (name) => {
    const id = add(name);
    expect(creds(id).hapoalimDeviceTokenGrant).toBeUndefined();
    expect((await toggle(id, true)).status).toBe(200);
    const first = testLogin(request({ credentialId: id }));
    await answer(1);
    await answer(2);
    const outcome = await (await first).json();
    expect(outcome.success).toBe(name === "remember");
    expect(JSON.stringify(outcome)).not.toContain("syntheticFirst");
    expect(creds(id).otpLongTermToken).toBe("v1.syntheticFirst");
    const view = await (await GET(request(), context(id))).json();
    expect(view.credentials).toEqual({ userCode: name });
    expect(view.hasTwoFactorToken).toBe(true);
    expect(view.rememberHapoalimDevice).toBe(true);
    const sync = await runScrapeForProvider({
      workspaceId: 1,
      workspaceName: "Test",
      credentialId: id,
      provider: "hapoalim",
      credentials: creds(id),
      startDate: new Date(),
      syncRunId: 1,
      manualTwoFactor: true,
      send: vi.fn(),
      interactiveRequest: request(),
    });
    expect(sync.success).toBe(true);
    expect(JSON.stringify(sync)).not.toContain("syntheticNext");
    expect(creds(id).otpLongTermToken).toBe("v1.syntheticNext");
    expect((await toggle(id, false)).status).toBe(200);
    expect(creds(id)).toEqual({ userCode: name, password: "synthetic" });
  },
  15000,
);
it("prevents state injection, retains on rename and clears on password or login changes", async () => {
  const id = add();
  const edit = (input: Record<string, string>) =>
    save(
      request({
        credentialId: id,
        label: "Renamed",
        credentials: { userCode: "remember", ...input },
      }),
    );
  await edit({ otpLongTermToken: "v1.injected", hapoalimDeviceTokenGrant: "forged" });
  expect(creds(id).otpLongTermToken).toBeUndefined();
  expect(creds(id).hapoalimDeviceTokenGrant).toBeUndefined();
  const changes: Record<string, string>[] = [{ password: "changed" }, { userCode: "other" }];
  for (const change of changes) {
    await toggle(id, true);
    const channel = hapoalimChannel(request(), 1, { id, credentials: creds(id) })!;
    expect(channel.remember?.("v1.syntheticFirst")).toBe(true);
    await edit({});
    expect(creds(id).otpLongTermToken).toBe("v1.syntheticFirst");
    await edit(change);
    expect(creds(id).hapoalimDeviceTokenGrant).toBeUndefined();
    expect(creds(id).otpLongTermToken).toBeUndefined();
  }
});
it("rejects stale completions across revocation, other accounts, workspaces, actors and deletion", async () => {
  const id = add(),
    other = add("other"),
    ws = createWorkspace("Independent").id;
  const foreign = add("remember", ws);
  await toggle(id, true);
  await toggle(other, true);
  const callback = () => hapoalimChannel(request(), 1, { id, credentials: creds(id) })!.remember!;
  const stale = callback();
  const state = { revision: creds(id).hapoalimDeviceTokenGrant, token: "v1.syntheticFirst" };
  expect(setHapoalimDevice(1, other, true, state)).toBe(false);
  expect(setHapoalimDevice(ws, id, true, state)).toBe(false);
  expect(getBankCredentials(ws, foreign)?.otpLongTermToken).toBeUndefined();
  session.id = 2;
  expect(stale(state.token)).toBe(false);
  session.isAdmin = false;
  expect((await toggle(id, false)).status).toBe(403);
  session.isAdmin = true;
  session.id = 1;
  await toggle(id, false);
  await toggle(id, true);
  expect(stale(state.token)).toBe(false);
  const first = callback();
  expect(first(state.token)).toBe(true);
  expect(first("v1.stale")).toBe(false);
  const changed = callback();
  setCredentialShare(1, id, { visibility: "private" });
  expect(changed(state.token)).toBe(false);
  expect(creds(id).otpLongTermToken).toBeUndefined();
  await toggle(id, true);
  const deleted = callback();
  deleteBankCredentials(1, id);
  expect(deleted(state.token)).toBe(false);
});

it("does not enable a different provider, an unsaved preference, or a manual connection with SMS disabled", async () => {
  const other = saveBankCredentials(
    1,
    "max",
    { password: "synthetic" },
    { requiresManualTwoFactor: true },
  );
  expect((await toggle(other, true)).status).toBe(400);
  const disabled = saveBankCredentials(
    1,
    "hapoalim",
    { userCode: "other", password: "synthetic" },
    { requiresManualTwoFactor: false },
  );
  expect((await toggle(disabled, true)).status).toBe(400);
  const id = add();
  expect((await PATCH(request({ rememberHapoalimDevice: "yes" }), context(id))).status).toBe(400);
  await toggle(id, true);
  const channel = hapoalimChannel(request(), 1, { id, credentials: creds(id) })!;
  expect(channel.remember?.("v1.syntheticFirst")).toBe(true);
  expect((await PATCH(request({ requiresManualTwoFactor: false }), context(id))).status).toBe(200);
  expect(creds(id).otpLongTermToken).toBeUndefined();
  expect(creds(id).hapoalimDeviceTokenGrant).toBeUndefined();
});

it("does not retain callback material or commit after cancelling enrollment", async () => {
  const id = add();
  await toggle(id, true);
  const first = testLogin(request({ credentialId: id }));
  await answer(1);
  await vi.waitFor(() => expect(pendingHapoalimSms(request(), 1)?.step).toBe(2), { timeout: 4000 });
  const second = pendingHapoalimSms(request(), 1)!;
  answerHapoalimSms(request(), 1, second.id);
  expect((await (await first).json()).success).toBe(false);
  expect(creds(id).otpLongTermToken).toBeUndefined();
}, 12000);

it.each(["remember", "one-challenge"])(
  "schedules opted-in Hapoalim once and stops on a challenge (%s)",
  async (name) => {
    const { syncWorkspace } = await import("@/server/sync/orchestrator");
    const { listNotifications } = await import("@/server/db/queries/notifications");
    const { createSyncRun, completeSyncRun } = await import("@/server/db/queries/sync-runs");
    const id = add(name);
    const schedule = () => syncWorkspace(1, id, vi.fn(), false, { mode: "enqueue" });
    expect((await schedule()).providers).toHaveLength(0);
    expect(setHapoalimDevice(1, id, true)).toBe(true);
    expect((await schedule()).providers).toHaveLength(0);
    expect(
      setHapoalimDevice(1, id, true, {
        revision: creds(id).hapoalimDeviceTokenGrant,
        token: "v1.syntheticFirst",
      }),
    ).toBe(true);
    expect((await schedule()).providers).toHaveLength(0);
    expect((await scheduleConsent(id, true)).ok).toBe(true);
    const outcome = await schedule();
    expect(outcome.providers).toHaveLength(1);
    expect(pendingHapoalimSms(request(), 1)).toBeUndefined();
    expect(JSON.stringify(outcome)).not.toContain("syntheticFirst");
    if (name === "remember") {
      expect(creds(id).otpLongTermToken).toBe("v1.syntheticNext");
      expect(outcome.providers[0].ok).toBe(true);
    } else {
      expect(outcome.providers[0]).toMatchObject({ ok: false, retryable: false });
      expect(creds(id).otpLongTermToken).toBeUndefined();
      expect(creds(id).hapoalimDeviceTokenGrant).toBeTruthy();
      expect((await schedule()).providers).toHaveLength(0);
      const needsManual = async () =>
        (await listNotifications(1)).filter((n) => n.kind === "syncFailed" && n.manualVerification);
      expect(await needsManual()).toHaveLength(1);
      completeSyncRun(createSyncRun(1, "hapoalim", id, "2026-01-01"), 0, 0);
      expect(await needsManual()).toHaveLength(0);
    }
  },
);

it("discards an unattended result if the enrollment was withdrawn while waiting", async () => {
  const { scheduledHapoalimChannel } = await import("@/server/sync/hapoalim-sms");
  const id = add();
  setHapoalimDevice(1, id, true);
  setHapoalimDevice(1, id, true, {
    revision: creds(id).hapoalimDeviceTokenGrant,
    token: "v1.syntheticFirst",
  });
  expect((await scheduleConsent(id, true)).ok).toBe(true);
  const saved = creds(id);
  const channel = scheduledHapoalimChannel(1, id, saved)!;
  setHapoalimDevice(1, id, false);
  channel.remember("v1.syntheticNext");
  expect(channel.finish()).toBe("revoked");
  expect(creds(id).otpLongTermToken).toBeUndefined();
  expect(scheduledHapoalimChannel(1, id, saved)).toBeUndefined();
});

it("separates schedule consent from remembering and invalidates a running job on withdrawal", async () => {
  const { scheduledHapoalimChannel } = await import("@/server/sync/hapoalim-sms");
  const id = add();
  expect((await scheduleConsent(id, true)).ok).toBe(false);
  await toggle(id, true);
  setHapoalimDevice(1, id, true, {
    revision: creds(id).hapoalimDeviceTokenGrant,
    token: "v1.syntheticFirst",
  });
  expect(scheduledHapoalimChannel(1, id, creds(id))).toBeUndefined();
  expect((await scheduleConsent(id, true)).ok).toBe(true);
  const channel = scheduledHapoalimChannel(1, id, creds(id))!;
  expect((await scheduleConsent(id, false)).ok).toBe(true);
  expect(channel.finish()).toBe("revoked");
  expect(creds(id).otpLongTermToken).toBe("v1.syntheticFirst");
  expect(scheduledHapoalimChannel(1, id, creds(id))).toBeUndefined();
  await scheduleConsent(id, true);
  await toggle(id, false);
  await toggle(id, true);
  expect((await (await GET(request(), context(id))).json()).scheduleHapoalim).toBe(false);
});

it("cancels an outstanding prompt after the saved login changes without device memory", async () => {
  const id = add();
  const channel = hapoalimChannel(request(), 1, { id, credentials: creds(id) })!;
  const waiting = channel.ask(1, new AbortController().signal);
  const prompt = pendingHapoalimSms(request(), 1)!;
  saveBankCredentials(
    1,
    "hapoalim",
    { userCode: "replacement", password: "synthetic" },
    { credentialId: id, requiresManualTwoFactor: true },
  );
  const rejected = expect(waiting).rejects.toThrow();
  expect(answerHapoalimSms(request(), 1, prompt.id, "000000")).toBe(false);
  await rejected;
  expect(pendingHapoalimSms(request(), 1)).toBeUndefined();
});
