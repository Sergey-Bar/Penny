import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkForUpdate: vi.fn(),
  installKind: vi.fn(),
  isDemoMode: vi.fn(),
  getGlobalSetting: vi.fn(),
  setGlobalSetting: vi.fn(),
  buildVersion: "1.1.2",
}));

vi.mock("../package.json", () => ({
  default: {
    get version() {
      return mocks.buildVersion;
    },
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/update/check", () => ({
  checkForUpdate: mocks.checkForUpdate,
  installKind: mocks.installKind,
  HOW_TO_UPDATE: { source: "pull", docker: "rerun", desktop: "download" },
}));
vi.mock("@/server/demo/mode", () => ({ isDemoMode: mocks.isDemoMode }));
vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: mocks.getGlobalSetting,
  setGlobalSetting: mocks.setGlobalSetting,
}));

import {
  currentInstall,
  latestUpdate,
  resetUpdateCache,
  setUpdateChannelSetting,
  setUpdateCheckSetting,
  updateChannelSetting,
  updateCheckSetting,
  updatesEnabled,
} from "@/server/update/latest";

beforeEach(() => {
  resetUpdateCache();
  mocks.buildVersion = "1.1.2";
  mocks.checkForUpdate.mockReset().mockResolvedValue({
    current: "1.1.2",
    latest: "1.3.0",
    url: "https://example.test/v1.3.0",
  });
  mocks.installKind.mockReset().mockReturnValue("docker");
  mocks.isDemoMode.mockReset().mockReturnValue(false);
  mocks.getGlobalSetting.mockReset().mockReturnValue(undefined);
  mocks.setGlobalSetting.mockReset();
  delete process.env.PENNY_UPDATE_CHECK;
  delete process.env.PENNY_INSTALL;
});

describe("update settings", () => {
  it("reads and writes the person's update-check switch", () => {
    mocks.getGlobalSetting.mockReturnValue("off");
    expect(updateCheckSetting()).toBe(false);
    mocks.getGlobalSetting.mockReturnValue("on");
    expect(updateCheckSetting()).toBe(true);
    setUpdateCheckSetting(false);
    expect(mocks.setGlobalSetting).toHaveBeenCalledWith("update_check", "off");
    setUpdateCheckSetting(true);
    expect(mocks.setGlobalSetting).toHaveBeenCalledWith("update_check", "on");
  });

  it("is disabled by env, demo mode or the setting", () => {
    process.env.PENNY_UPDATE_CHECK = "0";
    expect(updatesEnabled()).toBe(false);
    process.env.PENNY_UPDATE_CHECK = "1";
    mocks.isDemoMode.mockReturnValue(true);
    expect(updatesEnabled()).toBe(false);
    mocks.isDemoMode.mockReturnValue(false);
    mocks.getGlobalSetting.mockReturnValue("off");
    expect(updatesEnabled()).toBe(false);
    mocks.getGlobalSetting.mockReturnValue("on");
    expect(updatesEnabled()).toBe(true);
  });

  it("reads and writes the stable/beta channel and clears the cache on change", () => {
    expect(updateChannelSetting()).toBe("stable");
    mocks.getGlobalSetting.mockImplementation((key: string) =>
      key === "update_channel" ? "beta" : undefined,
    );
    expect(updateChannelSetting()).toBe("beta");
    setUpdateChannelSetting("beta");
    expect(mocks.setGlobalSetting).toHaveBeenCalledWith("update_channel", "beta");
  });

  it("reports the install kind", () => {
    mocks.installKind.mockImplementation((value) => value ?? "source");
    expect(currentInstall()).toBe("source");
    process.env.PENNY_INSTALL = "docker";
    expect(currentInstall()).toBe("docker");
    expect(mocks.installKind).toHaveBeenLastCalledWith("docker");
  });

  it("returns null when disabled, without asking GitHub", async () => {
    process.env.PENNY_UPDATE_CHECK = "0";
    expect(await latestUpdate()).toBeNull();
    expect(mocks.checkForUpdate).not.toHaveBeenCalled();
  });

  it("returns the new release with install instructions, then reuses the six-hour cache", async () => {
    const first = await latestUpdate();
    expect(first).toMatchObject({ latest: "1.3.0", install: "docker", howTo: "rerun" });
    expect(mocks.checkForUpdate).toHaveBeenCalledTimes(1);
    expect(mocks.checkForUpdate).toHaveBeenCalledWith({
      repo: "Sergey-Bar/Penny",
      current: expect.any(String),
      includePrerelease: false,
    });

    const second = await latestUpdate();
    expect(second).toEqual(first);
    expect(mocks.checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it("asks for pre-releases and marks the beta channel", async () => {
    mocks.getGlobalSetting.mockImplementation((key: string) =>
      key === "update_channel" ? "beta" : undefined,
    );
    const info = await latestUpdate();
    expect(info).toMatchObject({ channel: "beta" });
    expect(mocks.checkForUpdate).toHaveBeenCalledWith({
      repo: "Sergey-Bar/Penny",
      current: expect.any(String),
      includePrerelease: true,
    });
  });

  it("returns null when the check finds no newer release", async () => {
    mocks.checkForUpdate.mockResolvedValue(null);
    await expect(latestUpdate()).resolves.toBeNull();
  });

  it("asks GitHub again when the running version changes, instead of reusing the old cache", async () => {
    const first = await latestUpdate();
    expect(first).toMatchObject({ current: "1.1.2", latest: "1.3.0" });
    expect(mocks.checkForUpdate).toHaveBeenCalledTimes(1);

    mocks.buildVersion = "1.2.0";
    const second = await latestUpdate();
    expect(second).toMatchObject({ current: "1.2.0", latest: "1.3.0" });
    expect(mocks.checkForUpdate).toHaveBeenCalledTimes(2);
    expect(mocks.checkForUpdate).toHaveBeenLastCalledWith({
      repo: "Sergey-Bar/Penny",
      current: "1.2.0",
      includePrerelease: false,
    });
  });
});
