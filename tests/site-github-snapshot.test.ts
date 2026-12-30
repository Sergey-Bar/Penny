import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { buildSnapshot, installerDownloadSummary } from "../scripts/site/fetch-github.mjs";
import {
  INSTALLER_RELEASE_TAG,
  INSTALLER_RELEASE_URL,
  isOfficialInstallerAsset,
  isThinInstallerAsset,
  officialInstallerNames,
  thinInstallerFileName,
} from "../scripts/release/assets.mjs";

const asset = (name: string, download_count: number) => ({
  name,
  download_count,
  size: 10,
  browser_download_url: `https://github.com/Sergey-Bar/Penny/releases/download/x/${name}`,
});
const releases = [
  {
    tag_name: "v2.0.0-rc.1",
    prerelease: true,
    draft: false,
    assets: [asset("Penny-2.0.0-rc.1-installer-win32-x64.exe", 5)],
  },
  {
    tag_name: "v1.2.0",
    prerelease: false,
    draft: false,
    assets: [
      asset("Penny-1.2.0-server-win32-x64.tar.zst", 20),
      asset("update-manifest.json", 11),
      asset("Penny-1.2.0-launcher-win32-x64.tar.zst", 3),
      asset("Penny-1.2.0-installer-win32-x64.exe", 3),
      asset("Penny-Setup-1.2.0.exe", 50),
      asset("Penny-1.2.0-arm64.dmg", 40),
    ],
  },
  {
    tag_name: INSTALLER_RELEASE_TAG,
    prerelease: false,
    draft: false,
    assets: [
      asset("Penny-Installer-win32-x64.exe", 7),
      asset("Penny-Installer-linux-x64.deb", 2),
      asset("Penny-Installer-linux-x64.tar.gz", 1),
      asset("SHA256SUMS.txt", 9),
      asset("SHA256SUMS.txt.sig", 9),
      asset("Penny-installer-v1.sbom.cdx.json", 4),
    ],
  },
];
const people = [
  {
    login: "dana",
    type: "User",
    contributions: 4,
    avatar_url: "https://avatars.githubusercontent.com/u/1",
  },
  {
    login: "Claude",
    type: "User",
    contributions: 9,
    avatar_url: "https://avatars.githubusercontent.com/u/2",
  },
  {
    login: "dependabot[bot]",
    type: "Bot",
    contributions: 30,
    avatar_url: "https://avatars.githubusercontent.com/u/3",
  },
];

describe("the site's GitHub snapshot", () => {
  it("takes the latest application release, installer-v1 downloads only, and people only", () => {
    const snapshot = buildSnapshot({ stargazers_count: 12 }, releases, people, new Date(0));
    expect(snapshot.stars).toBe(12);
    // installer-v1 is never treated as the latest application release.
    expect(snapshot.latest.tag_name).toBe("v1.2.0");
    // Only the three assets in the fixed `installer-v1` release: 7 + 2 + 1. Historical/versioned
    // installers, checksums, SBOM, components, manifests and legacy .exe/.dmg are excluded.
    expect(snapshot.downloads).toBe(10);
    expect(snapshot.downloadsByPlatform).toEqual({ "win32-x64": 7, "linux-x64": 3 });
    expect(snapshot.downloadsByKind).toEqual({ exe: 7, deb: 2, "tar.gz": 1 });
    expect(snapshot.installerRelease).toEqual({
      tag: INSTALLER_RELEASE_TAG,
      url: INSTALLER_RELEASE_URL,
      publishedAt: null,
    });
    expect(snapshot.latest.version).toBe("1.2.0");
    expect(Object.keys(snapshot.latest.installers)).toEqual(officialInstallerNames());
    expect(snapshot.latest.installers["Penny-Installer-win32-x64.exe"]).toEqual({
      size: 10,
      downloads: 7,
    });
    expect(snapshot.latest.installers["Penny-Installer-linux-x64.deb"]).toEqual({
      size: 10,
      downloads: 2,
    });
    expect(snapshot.contributors).toEqual([
      { login: "dana", avatar: "https://avatars.githubusercontent.com/u/1", count: 4 },
    ]);
    expect(snapshot.generatedAt).toBe("1970-01-01T00:00:00.000Z");
  });

  it("reports zero installer downloads while the fixed installer release does not exist yet", () => {
    const withoutFixed = releases.filter((release) => release.tag_name !== INSTALLER_RELEASE_TAG);
    const snapshot = buildSnapshot({ stargazers_count: 1 }, withoutFixed, people, new Date(0));
    expect(snapshot.downloads).toBe(0);
    expect(snapshot.installerRelease).toBeNull();
    expect(snapshot.latest.tag_name).toBe("v1.2.0");
    expect(snapshot.latest.installers["Penny-Installer-win32-x64.exe"]).toBeNull();
  });

  it("counts only official installer-v1 assets and never historical or checksum assets", () => {
    const summary = installerDownloadSummary([
      {
        tag_name: "v9.9.9",
        assets: [asset("Penny-9.9.9-installer-win32-x64.exe", 100)],
      },
      {
        tag_name: INSTALLER_RELEASE_TAG,
        assets: [
          asset("Penny-Installer-win32-x64.exe", 5),
          asset("Penny-Installer-linux-x64.deb", 4),
          asset("Penny-Installer-linux-x64.tar.gz", 3),
          asset("Penny-Installer-win32-arm64.exe", 50),
          asset("Penny-Installer-macos-arm64.dmg", 60),
          asset("SHA256SUMS.txt", 70),
          asset("Penny-installer-v1.sbom.cdx.json", 80),
        ],
      },
    ]);
    expect(summary.downloads).toBe(12);
    expect(summary.byPlatform).toEqual({ "win32-x64": 5, "linux-x64": 7 });
  });

  it("recognizes the fixed installer names across Windows and Linux", () => {
    expect(thinInstallerFileName("1.2.0", "win32", "x64")).toBe("Penny-Installer-win32-x64.exe");
    expect(thinInstallerFileName("1.2.0", "linux", "x64")).toBe("Penny-Installer-linux-x64.tar.gz");
    expect(() => thinInstallerFileName("1.2.0", "darwin", "arm64")).toThrow();
    expect(() => thinInstallerFileName("1.2.0", "linux", "arm64")).toThrow();
    expect(isOfficialInstallerAsset("Penny-Installer-win32-x64.exe")).toBe(true);
    expect(isOfficialInstallerAsset("Penny-Installer-linux-x64.deb")).toBe(true);
    expect(isOfficialInstallerAsset("Penny-Installer-linux-x64.tar.gz")).toBe(true);
    expect(isOfficialInstallerAsset("Penny-1.2.0-installer-win32-x64.exe")).toBe(false);
    expect(isOfficialInstallerAsset("Penny-Installer-darwin-arm64.tar.gz")).toBe(false);
    expect(isThinInstallerAsset("Penny-Installer-win32-x64.exe")).toBe(true);
    expect(isThinInstallerAsset("Penny-Installer-linux-x64.deb")).toBe(true);
    expect(isThinInstallerAsset("Penny-Installer-linux-x64.tar.gz")).toBe(true);
    expect(isThinInstallerAsset("Penny-1.2.0-installer-win32-x64.exe")).toBe(true);
    expect(isThinInstallerAsset("Penny-1.2.0-installer-linux-x64.tar.gz")).toBe(true);
    expect(isThinInstallerAsset("Penny-1.2.0-installer-darwin-x64.tar.gz")).toBe(true);
    expect(isThinInstallerAsset("Penny-Setup-1.2.0.exe")).toBe(false);
    expect(isThinInstallerAsset("Penny-1.2.0-x64.dmg")).toBe(false);
    expect(isThinInstallerAsset("Penny-1.2.0-launcher-win32-x64.tar.zst")).toBe(false);
    expect(isThinInstallerAsset("Penny-1.2.0-installer-linux-x64")).toBe(false);
    expect(isThinInstallerAsset("Penny-1.2.0-server-win32-x64.zip")).toBe(false);
    expect(isThinInstallerAsset("update-manifest.json")).toBe(false);
    expect(isThinInstallerAsset("SHA256SUMS.txt")).toBe(false);
  });

  it("refuses an answer it cannot use, so the last snapshot stays", () => {
    expect(() => buildSnapshot({}, releases, people)).toThrow();
    expect(() => buildSnapshot({ stargazers_count: 1 }, [], people)).toThrow();
    expect(() => buildSnapshot({ stargazers_count: 1 }, releases, [])).toThrow();
  });

  it("is committed with a release the install page can use and no installer asset in the latest release", () => {
    const snapshot = JSON.parse(readFileSync("website/assets/github.json", "utf8"));
    expect(typeof snapshot.downloads).toBe("number");
    expect(snapshot.latest.tag_name).toMatch(/^v\d+\.\d+\.\d+/);
    expect(snapshot.latest.tag_name).not.toBe(INSTALLER_RELEASE_TAG);
    expect(snapshot.latest.assets.length).toBeGreaterThan(0);
    for (const assetEntry of snapshot.latest.assets) {
      expect(assetEntry.name).toBeTruthy();
      expect(assetEntry.browser_download_url).toContain("/releases/download/");
      expect(assetEntry.name).not.toMatch(/^Penny-Installer-/);
    }
    expect(
      snapshot.installerRelease === null || snapshot.installerRelease.tag === INSTALLER_RELEASE_TAG,
    ).toBe(true);
    if (snapshot.installerRelease)
      expect(snapshot.installerRelease.url).toBe(INSTALLER_RELEASE_URL);
    expect(snapshot.contributors.length).toBeGreaterThan(0);
  });

  it("leaves no script on the site that calls GitHub's API", () => {
    const scripts = ["website", "website/assets"].flatMap((dir) =>
      readdirSync(dir)
        .filter((file) => file.endsWith(".js"))
        .map((file) => path.join(dir, file)),
    );
    expect(scripts.length).toBeGreaterThan(5);
    for (const file of scripts)
      expect(readFileSync(file, "utf8"), file).not.toContain("api.github.com");
  });
});
