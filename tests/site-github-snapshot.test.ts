import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { buildSnapshot } from "../scripts/site/fetch-github.mjs";
import { isThinInstallerAsset, thinInstallerFileName } from "../scripts/release/assets.mjs";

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
      asset("Penny-Installer-win32-x64.exe", 7),
      asset("Penny-Installer-linux-x64.deb", 2),
      asset("Penny-Installer-linux-x64.tar.gz", 1),
      asset("Penny-1.2.0-installer-win32-x64.exe", 3),
      asset("Penny-Setup-1.2.0.exe", 50),
      asset("Penny-1.2.0-arm64.dmg", 40),
      asset("Penny-1.2.0-server-win32-x64.tar.zst", 20),
      asset("update-manifest.json", 11),
      asset("latest.yml", 900),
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
  it("takes the latest published release, thin-installer downloads only, and people only", () => {
    const snapshot = buildSnapshot({ stargazers_count: 12 }, releases, people, new Date(0));
    expect(snapshot.stars).toBe(12);
    expect(snapshot.latest.tag_name).toBe("v1.2.0");
    // Only thin installer assets across releases: 5 (historical prerelease) + 7 + 2 + 1 + 3.
    // Legacy .exe/.dmg, components and manifests are excluded.
    expect(snapshot.downloads).toBe(18);
    expect(snapshot.latest.version).toBe("1.2.0");
    expect(Object.keys(snapshot.latest.installers)).toEqual([
      "Penny-Installer-win32-x64.exe",
      "Penny-Installer-linux-x64.deb",
      "Penny-Installer-linux-x64.tar.gz",
    ]);
    expect(snapshot.latest.installers["Penny-Installer-win32-x64.exe"]?.size).toBe(10);
    expect(snapshot.contributors).toEqual([
      { login: "dana", avatar: "https://avatars.githubusercontent.com/u/1", count: 4 },
    ]);
    expect(snapshot.generatedAt).toBe("1970-01-01T00:00:00.000Z");
  });

  it("recognizes the stable installer names across Windows and Linux", () => {
    expect(thinInstallerFileName("1.2.0", "win32", "x64")).toBe("Penny-Installer-win32-x64.exe");
    expect(thinInstallerFileName("1.2.0", "linux", "x64")).toBe("Penny-Installer-linux-x64.tar.gz");
    expect(() => thinInstallerFileName("1.2.0", "darwin", "arm64")).toThrow();
    expect(() => thinInstallerFileName("1.2.0", "linux", "arm64")).toThrow();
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

  it("is committed with a release the download links can use", () => {
    const snapshot = JSON.parse(readFileSync("website/assets/github.json", "utf8"));
    expect(typeof snapshot.downloads).toBe("number");
    expect(snapshot.latest.tag_name).toMatch(/^v\d+\.\d+\.\d+/);
    expect(snapshot.latest.assets.length).toBeGreaterThan(0);
    for (const assetEntry of snapshot.latest.assets) {
      expect(assetEntry.name).toBeTruthy();
      expect(assetEntry.browser_download_url).toContain("/releases/download/");
    }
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
