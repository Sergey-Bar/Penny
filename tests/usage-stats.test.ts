import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  store: new Map<string, string>(),
  demo: false,
}));

vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: (key: string) => mocks.store.get(key) ?? null,
  setGlobalSetting: (key: string, value: string) => void mocks.store.set(key, value),
  deleteGlobalSetting: (key: string) => void mocks.store.delete(key),
}));
vi.mock("@/server/demo/mode", () => ({
  isDemoMode: () => mocks.demo,
}));

import {
  buildPayload,
  markUsageNoticeSeen,
  recordUsageActivity,
  resetUsageAttemptGuard,
  resetUsageIdentity,
  setUsageStatsEnabled,
  usageNoticeSeen,
  usageStatsAvailable,
  usageStatsEnabled,
} from "@/server/usage/stats";

const URL_ = "https://stats.example.test/v1/ping";

const ok = () => new Response(null, { status: 204 });
const fail = () => new Response("nope", { status: 500 });
const success = vi.fn(async () => ok());

beforeEach(() => {
  mocks.store.clear();
  mocks.demo = false;
  success.mockReset().mockImplementation(async () => ok());
  delete process.env.PENNY_USAGE_STATS;
  process.env.PENNY_USAGE_STATS_URL = URL_;
  process.env.PENNY_INSTALL = "desktop";
  resetUsageAttemptGuard();
});

describe("usage availability and consent", () => {
  it("is off before the notice and on after it when usage_stats is absent", () => {
    expect(usageNoticeSeen()).toBe(false);
    expect(usageStatsEnabled()).toBe(false);

    markUsageNoticeSeen();
    expect(usageNoticeSeen()).toBe(true);
    expect(usageStatsEnabled()).toBe(true);
  });

  it("lets an explicit off win over the notice", () => {
    markUsageNoticeSeen();
    setUsageStatsEnabled(false);
    expect(usageStatsEnabled()).toBe(false);
    expect(mocks.store.get("usage_stats")).toBe("off");
    setUsageStatsEnabled(true);
    expect(usageStatsEnabled()).toBe(true);
  });

  it("is unavailable in the demo, with the kill switch, or without a valid HTTPS URL", () => {
    markUsageNoticeSeen();
    mocks.demo = true;
    expect(usageStatsAvailable()).toBe(false);
    mocks.demo = false;

    process.env.PENNY_USAGE_STATS = "0";
    expect(usageStatsAvailable()).toBe(false);
    delete process.env.PENNY_USAGE_STATS;

    delete process.env.PENNY_USAGE_STATS_URL;
    expect(usageStatsAvailable()).toBe(false);
    process.env.PENNY_USAGE_STATS_URL = "not a url";
    expect(usageStatsAvailable()).toBe(false);
    process.env.PENNY_USAGE_STATS_URL = "http://stats.example.test/v1/ping";
    expect(usageStatsAvailable()).toBe(false);
    process.env.PENNY_USAGE_STATS_URL = "https://user:pass@stats.example.test/v1/ping";
    expect(usageStatsAvailable()).toBe(false);
    process.env.PENNY_USAGE_STATS_URL = `https://stats.example.test/${"x".repeat(512)}`;
    expect(usageStatsAvailable()).toBe(false);
    process.env.PENNY_USAGE_STATS_URL = URL_;
    expect(usageStatsAvailable()).toBe(true);
  });
});

describe("usage payload", () => {
  it("has exactly the allowlist keys and none of the forbidden ones", () => {
    markUsageNoticeSeen();
    const payload = buildPayload();
    expect(Object.keys(payload).sort()).toEqual(
      ["firstRun", "install", "installId", "schema", "version"].sort(),
    );
    for (const forbidden of [
      "workspaceId",
      "profileId",
      "household",
      "locale",
      "timezone",
      "os",
      "arch",
      "ip",
      "accounts",
      "transactions",
    ])
      expect(payload).not.toHaveProperty(forbidden);
    expect(payload.installId).toMatch(/^[a-f0-9]{32}$/);
    expect(payload.install).toBe("desktop");
    expect(payload.schema).toBe(1);
  });

  it("reports firstRun until the first 2xx, then false", async () => {
    markUsageNoticeSeen();
    expect(buildPayload().firstRun).toBe(true);

    const now = new Date("2026-12-15T10:00:00Z");
    await expect(recordUsageActivity({ fetchFn: success, now: () => now })).resolves.toBe(true);
    expect(buildPayload().firstRun).toBe(false);

    const call = success.mock.calls[0] as unknown as [string, RequestInit, number];
    const body = JSON.parse(String(call[1].body));
    expect(body.firstRun).toBe(true);
    expect(body.installId).toBe(buildPayload().installId);
  });

  it("keeps firstRun true after a failed send", async () => {
    markUsageNoticeSeen();
    const now = new Date("2026-12-15T10:00:00Z");
    await expect(
      recordUsageActivity({ fetchFn: vi.fn(async () => fail()), now: () => now }),
    ).resolves.toBe(false);
    expect(buildPayload().firstRun).toBe(true);
  });

  it("replaces a malformed stored install ID and survives a throwing fetch", async () => {
    markUsageNoticeSeen();
    mocks.store.set("usage_install_id", "not-an-id");
    expect(buildPayload().installId).toMatch(/^[a-f0-9]{32}$/);
    expect(mocks.store.get("usage_install_id")).toMatch(/^[a-f0-9]{32}$/);

    const now = new Date("2026-12-15T10:00:00Z");
    await expect(
      recordUsageActivity({
        fetchFn: vi.fn(async () => {
          throw new Error("offline");
        }),
        now: () => now,
      }),
    ).resolves.toBe(false);
    expect(mocks.store.get("usage_last_sent_day")).toBeUndefined();
  });
});

describe("usage schedule", () => {
  it("sends once per UTC day and again the next day", async () => {
    markUsageNoticeSeen();
    const first = new Date("2026-12-15T10:00:00Z");
    await expect(recordUsageActivity({ fetchFn: success, now: () => first })).resolves.toBe(true);
    await expect(
      recordUsageActivity({ fetchFn: success, now: () => new Date("2026-12-15T22:00:00Z") }),
    ).resolves.toBe(false);
    expect(success).toHaveBeenCalledTimes(1);

    await expect(
      recordUsageActivity({ fetchFn: success, now: () => new Date("2026-12-16T01:00:00Z") }),
    ).resolves.toBe(true);
    expect(success).toHaveBeenCalledTimes(2);
  });

  it("does not advance the day on failure and backs off for an hour", async () => {
    markUsageNoticeSeen();
    const t0 = new Date("2026-12-15T10:00:00Z");
    const failing = vi.fn(async () => fail());
    await expect(recordUsageActivity({ fetchFn: failing, now: () => t0 })).resolves.toBe(false);
    expect(mocks.store.get("usage_last_sent_day")).toBeUndefined();

    await expect(
      recordUsageActivity({ fetchFn: success, now: () => new Date("2026-12-15T10:30:00Z") }),
    ).resolves.toBe(false);
    expect(success).not.toHaveBeenCalled();

    await expect(
      recordUsageActivity({ fetchFn: success, now: () => new Date("2026-12-15T11:01:00Z") }),
    ).resolves.toBe(true);
    expect(mocks.store.get("usage_last_sent_day")).toBe("2026-12-15");
  });

  it("sends nothing when the count is off or unavailable", async () => {
    const now = new Date("2026-12-15T10:00:00Z");
    await expect(recordUsageActivity({ fetchFn: success, now: () => now })).resolves.toBe(false);
    markUsageNoticeSeen();
    setUsageStatsEnabled(false);
    await expect(recordUsageActivity({ fetchFn: success, now: () => now })).resolves.toBe(false);
    expect(success).not.toHaveBeenCalled();
  });
});

describe("usage identity", () => {
  it("resets to a new random ID and clears the markers", async () => {
    markUsageNoticeSeen();
    const now = new Date("2026-12-15T10:00:00Z");
    await recordUsageActivity({ fetchFn: success, now: () => now });
    const before = buildPayload().installId;
    expect(mocks.store.get("usage_first_run_sent")).toBe("1");

    resetUsageIdentity();
    const after = buildPayload().installId;
    expect(after).toMatch(/^[a-f0-9]{32}$/);
    expect(after).not.toBe(before);
    expect(mocks.store.get("usage_first_run_sent")).toBeUndefined();
    expect(mocks.store.get("usage_last_sent_day")).toBeUndefined();
    expect(buildPayload().firstRun).toBe(true);
  });
});
