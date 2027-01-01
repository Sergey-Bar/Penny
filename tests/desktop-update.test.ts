import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const { isNewer, checksumFor, latestManifestUrls, signatureValid } = createRequire(import.meta.url)(
  "../desktop/update.cjs",
) as {
  isNewer: (a: string, b: string) => boolean;
  checksumFor: (listing: string, file: string) => string | null;
  latestManifestUrls: (repo: string) => {
    manifestUrl: string;
    manifestSignatureUrl: string;
  } | null;
  signatureValid: (listing: string, sig: string, publicKey?: string) => boolean;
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
    const listing = `${"b".repeat(64)}  Penny-Installer-linux-x64.tar.gz\n${h} *Penny-Installer-win32-x64.exe\n`;
    expect(checksumFor(listing, "Penny-Installer-win32-x64.exe")).toBe(h);
    expect(checksumFor(listing, "Penny-9.9.9-installer-win32-x64.exe")).toBeNull();
  });

  it("points at the stable latest manifest without calling the GitHub API", () => {
    expect(latestManifestUrls("Sergey-Bar/Penny")).toEqual({
      manifestUrl:
        "https://github.com/Sergey-Bar/Penny/releases/latest/download/update-manifest.json",
      manifestSignatureUrl:
        "https://github.com/Sergey-Bar/Penny/releases/latest/download/update-manifest.json.sig",
    });
    expect(latestManifestUrls("evil.com/x/y")).toBeNull();
    expect(latestManifestUrls("")).toBeNull();
  });

  it("keeps the signature helper for the manifest and checksum list", () => {
    expect(signatureValid("abc", "not base64")).toBe(false);
  });
});
