import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  readV3LocalPrefs,
  v3UsageAvailable,
  v3UsageState,
  writeV3LocalPrefs,
} from "@/server/v3/local-prefs";

const originalDataDir = process.env.PENNY_DATA_DIR;
const originalUrl = process.env.PENNY_USAGE_STATS_URL;
const originalStats = process.env.PENNY_USAGE_STATS;
const originalDemo = process.env.PENNY_DEMO;
const dirs: string[] = [];

function tempDataDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-prefs-"));
  dirs.push(dir);
  process.env.PENNY_DATA_DIR = dir;
  return dir;
}

afterEach(() => {
  process.env.PENNY_DATA_DIR = originalDataDir;
  process.env.PENNY_USAGE_STATS_URL = originalUrl;
  process.env.PENNY_USAGE_STATS = originalStats;
  process.env.PENNY_DEMO = originalDemo;
  vi.unstubAllEnvs();
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("v3 local preferences", () => {
  it("returns defaults when the file is missing or corrupt", () => {
    const dir = tempDataDir();
    expect(readV3LocalPrefs()).toEqual({
      usageEnabled: true,
      usageNoticeSeen: false,
      usageInstallId: null,
      updateEnabled: true,
      updateChannel: "stable",
    });
    fs.writeFileSync(path.join(dir, "v3-preferences.json"), "{broken");
    expect(readV3LocalPrefs()).toEqual({
      usageEnabled: true,
      usageNoticeSeen: false,
      usageInstallId: null,
      updateEnabled: true,
      updateChannel: "stable",
    });
  });

  it("writes atomically with owner-only permissions and normalizes stored values", () => {
    const dir = tempDataDir();
    const saved = writeV3LocalPrefs({
      usageEnabled: false,
      usageNoticeSeen: true,
      usageInstallId: "a".repeat(32),
      updateEnabled: false,
      updateChannel: "beta",
    });
    expect(saved).toMatchObject({
      usageEnabled: false,
      usageNoticeSeen: true,
      usageInstallId: "a".repeat(32),
      updateEnabled: false,
      updateChannel: "beta",
    });
    expect(readV3LocalPrefs()).toEqual(saved);
    const file = path.join(dir, "v3-preferences.json");
    if (process.platform !== "win32") {
      expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    }
    fs.writeFileSync(
      file,
      JSON.stringify({
        usageEnabled: "yes",
        usageNoticeSeen: 1,
        usageInstallId: "not-a-hex-id",
        updateEnabled: "no",
        updateChannel: "nightly",
      }),
    );
    expect(readV3LocalPrefs()).toEqual({
      usageEnabled: true,
      usageNoticeSeen: false,
      usageInstallId: null,
      updateEnabled: true,
      updateChannel: "stable",
    });
  });

  it("reports usage availability only for a plain HTTPS collector URL", () => {
    vi.stubEnv("PENNY_USAGE_STATS", "0");
    vi.stubEnv("PENNY_USAGE_STATS_URL", "https://collector.example/usage");
    expect(v3UsageAvailable()).toBe(false);

    vi.stubEnv("PENNY_USAGE_STATS", "1");
    expect(v3UsageAvailable()).toBe(true);

    vi.stubEnv("PENNY_DEMO", "1");
    expect(v3UsageAvailable()).toBe(false);
    vi.stubEnv("PENNY_DEMO", "");

    for (const bad of [
      "",
      "http://collector.example/usage",
      "https://user:pass@collector.example/usage",
      `https://collector.example/${"a".repeat(520)}`,
      "not a url",
    ]) {
      vi.stubEnv("PENNY_USAGE_STATS_URL", bad);
      expect(v3UsageAvailable(), bad).toBe(false);
    }
  });

  it("derives usage state from availability, notice and the toggle", () => {
    tempDataDir();
    vi.stubEnv("PENNY_USAGE_STATS", "1");
    vi.stubEnv("PENNY_USAGE_STATS_URL", "https://collector.example/usage");
    expect(v3UsageState()).toEqual({ enabled: false, available: true, noticeSeen: false });
    writeV3LocalPrefs({ usageNoticeSeen: true });
    expect(v3UsageState()).toEqual({ enabled: true, available: true, noticeSeen: true });
    writeV3LocalPrefs({ usageEnabled: false });
    expect(v3UsageState()).toEqual({ enabled: false, available: true, noticeSeen: true });
    vi.stubEnv("PENNY_USAGE_STATS", "0");
    expect(v3UsageState()).toEqual({ enabled: false, available: false, noticeSeen: true });
  });
});
