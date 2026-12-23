import { describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";

const { isNewer, checksumFor, latestRelease } = createRequire(import.meta.url)(
  "../desktop/update.cjs",
) as {
  isNewer: (a: string, b: string) => boolean;
  checksumFor: (listing: string, file: string) => string | null;
  latestRelease: (o: { repo: string; current: string; fetchImpl?: typeof fetch }) => Promise<{
    version: string;
    tag: string;
    manifestUrl: string;
    manifestSignatureUrl: string;
    files: string[];
  } | null>;
};

describe("desktop release helpers", () => {
  it("offers only a newer, final release", () => {
    expect(isNewer("1.10.0", "1.9.3")).toBe(true);
    expect(isNewer("1.2.3", "1.2.3")).toBe(false);
    expect(isNewer("1.2.2", "1.2.3")).toBe(false);
    expect(isNewer("2.0.0-beta.1", "1.0.0")).toBe(false);
    expect(isNewer("1.2.4", "1.2.3-dev")).toBe(true);
  });

  it("reads the installer's hash from a sha256sum listing", () => {
    const h = "a".repeat(64);
    const listing = `${"b".repeat(64)}  Penny-1.0.0-installer-darwin-arm64.tar.gz\r\n${h} *Penny-1.0.0-installer-win32-x64.exe\n`;
    expect(checksumFor(listing, "Penny-1.0.0-installer-win32-x64.exe")).toBe(h);
    expect(checksumFor(listing, "Penny-9.9.9-installer-win32-x64.exe")).toBeNull();
  });

  it("never offers a download for a non-version tag, and never downloads bytes itself", async () => {
    const calls: string[] = [];
    const response = new Response(JSON.stringify({ tag_name: "v9.9.9/../../evil", assets: [] }));
    const result = await latestRelease({
      repo: "x/y",
      current: "1.0.0",
      fetchImpl: (async (url: string) => {
        calls.push(url);
        return response;
      }) as unknown as typeof fetch,
    });
    expect(result).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("/releases/latest");
  });

  it("points the launcher at the stable manifest and signature of the newer tag", async () => {
    const result = await latestRelease({
      repo: "Sergey-Bar/Penny",
      current: "4.0.0",
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({ tag_name: "v4.1.0", draft: false, prerelease: false, assets: [] }),
        )) as unknown as typeof fetch,
    });
    expect(result).toMatchObject({ version: "4.1.0", tag: "v4.1.0" });
    expect(result?.manifestUrl).toBe(
      "https://github.com/Sergey-Bar/Penny/releases/download/v4.1.0/update-manifest.json",
    );
    expect(result?.manifestSignatureUrl).toBe(
      "https://github.com/Sergey-Bar/Penny/releases/download/v4.1.0/update-manifest.json.sig",
    );
    expect(result?.files).toContain("update-manifest.json");
  });
});
