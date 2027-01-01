import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const { parseControlUrl, launcherControlConfig, shouldRequestLauncherUpdate, controlEnabled } =
  createRequire(import.meta.url)("../desktop/launcher-control.cjs") as {
    parseControlUrl: (v: unknown) => string | null;
    launcherControlConfig: (env: Record<string, string | undefined>) => {
      url: string;
      token: string;
    } | null;
    shouldRequestLauncherUpdate: (state: {
      platform: string;
      packaged: boolean;
      envDisabled: boolean;
      setting: { enabled?: boolean } | null;
      state: { interactive?: boolean; unlocked?: boolean; updateEnabled?: boolean } | null;
    }) => boolean;
    controlEnabled: (config: unknown) => boolean;
  };

describe("launcher control", () => {
  it("accepts only loopback http URLs and a random launch token", () => {
    expect(parseControlUrl("http://127.0.0.1:43111")).toBe("http://127.0.0.1:43111");
    expect(parseControlUrl("http://localhost:43111/path")).toBe("http://localhost:43111");
    expect(parseControlUrl("https://127.0.0.1:43111")).toBeNull();
    expect(parseControlUrl("http://192.168.1.5:43111")).toBeNull();
    expect(parseControlUrl("http://evil.example:43111")).toBeNull();
    expect(parseControlUrl("http://user:pass@127.0.0.1:1")).toBeNull();
    expect(parseControlUrl("not a url")).toBeNull();
    expect(
      launcherControlConfig({
        PENNY_LAUNCHER_CONTROL: "http://127.0.0.1:43111",
        PENNY_LAUNCHER_TOKEN: "short",
      }),
    ).toBeNull();
    const config = launcherControlConfig({
      PENNY_LAUNCHER_CONTROL: "http://127.0.0.1:43111",
      PENNY_LAUNCHER_TOKEN: "a".repeat(32),
    });
    expect(config).toEqual({ url: "http://127.0.0.1:43111", token: "a".repeat(32) });
    expect(controlEnabled(config)).toBe(true);
    expect(controlEnabled(null)).toBe(false);
  });

  it("checks for updates only when interactive, unlocked and enabled", () => {
    const base = {
      platform: "win32",
      packaged: true,
      envDisabled: false,
      setting: { enabled: true },
      state: { interactive: true, unlocked: true, updateEnabled: true },
    };
    expect(shouldRequestLauncherUpdate(base)).toBe(true);
    expect(shouldRequestLauncherUpdate({ ...base, platform: "linux" })).toBe(true);
    expect(shouldRequestLauncherUpdate({ ...base, platform: "darwin" })).toBe(false);
    expect(shouldRequestLauncherUpdate({ ...base, platform: "freebsd" })).toBe(false);
    expect(shouldRequestLauncherUpdate({ ...base, packaged: false })).toBe(false);
    expect(shouldRequestLauncherUpdate({ ...base, envDisabled: true })).toBe(false);
    expect(shouldRequestLauncherUpdate({ ...base, setting: null })).toBe(false);
    expect(shouldRequestLauncherUpdate({ ...base, setting: { enabled: false } })).toBe(false);
    expect(
      shouldRequestLauncherUpdate({
        ...base,
        state: { interactive: true, unlocked: false, updateEnabled: true },
      }),
    ).toBe(false);
    expect(
      shouldRequestLauncherUpdate({
        ...base,
        state: { interactive: false, unlocked: true, updateEnabled: true },
      }),
    ).toBe(false);
    expect(
      shouldRequestLauncherUpdate({
        ...base,
        state: { interactive: true, unlocked: true, updateEnabled: false },
      }),
    ).toBe(false);
    expect(shouldRequestLauncherUpdate({ ...base, state: null })).toBe(false);
  });
});
