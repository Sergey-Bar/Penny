import { describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";

const { isNewer, checksumFor, shouldCheckForUpdates } = createRequire(import.meta.url)(
  "../desktop/update.cjs",
) as {
  isNewer: (a: string, b: string) => boolean;
  checksumFor: (listing: string, file: string) => string | null;
  shouldCheckForUpdates: (state: {
    platform: string;
    packaged: boolean;
    pending: boolean;
    envDisabled: boolean;
    setting: { enabled?: boolean } | null;
  }) => boolean;
};

describe("desktop self-update", () => {
  const allowed = {
    platform: "win32",
    packaged: true,
    pending: false,
    envDisabled: false,
    setting: { enabled: true },
  };

  it("never downloads while the app is locked and the setting cannot be read", () => {
    // A locked app answers 401: the fetch helper resolves to null, and that must mean "off".
    expect(shouldCheckForUpdates({ ...allowed, setting: null })).toBe(false);
    expect(shouldCheckForUpdates({ ...allowed, setting: { enabled: false } })).toBe(false);
    expect(shouldCheckForUpdates({ ...allowed, setting: { enabled: true } })).toBe(true);
  });

  it("stays off where the shell cannot update itself", () => {
    expect(shouldCheckForUpdates({ ...allowed, platform: "darwin" })).toBe(false);
    expect(shouldCheckForUpdates({ ...allowed, packaged: false })).toBe(false);
    expect(shouldCheckForUpdates({ ...allowed, pending: true })).toBe(false);
    expect(shouldCheckForUpdates({ ...allowed, envDisabled: true })).toBe(false);
  });

  it("offers only a newer, final release", () => {
    expect(isNewer("1.10.0", "1.9.3")).toBe(true);
    expect(isNewer("1.2.3", "1.2.3")).toBe(false);
    expect(isNewer("1.2.2", "1.2.3")).toBe(false);
    expect(isNewer("2.0.0-beta.1", "1.0.0")).toBe(false);
    expect(isNewer("1.2.4", "1.2.3-dev")).toBe(true);
  });
  it("reads the installer's hash from a sha256sum listing", () => {
    const h = "a".repeat(64);
    const listing = `${"b".repeat(64)}  Penny-1.0.0-arm64.dmg\r\n${h} *Penny-Setup-1.0.0.exe\n`;
    expect(checksumFor(listing, "Penny-Setup-1.0.0.exe")).toBe(h);
    expect(checksumFor(listing, "Penny-Setup-9.9.9.exe")).toBeNull();
  });
  it("ignores a release whose tag is not a plain version, so it never reaches a file path", async () => {
    const { downloadUpdate } = createRequire(import.meta.url)("../desktop/update.cjs") as {
      downloadUpdate: (o: { repo: string; current: string; dir: string }) => Promise<unknown>;
    };
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({ tag_name: "v9.9.9/../../evil", assets: [] }));
    });
    try {
      expect(await downloadUpdate({ repo: "x/y", current: "1.0.0", dir: "unused" })).toBeNull();
      expect(calls).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
