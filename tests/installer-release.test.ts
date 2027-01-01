import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  INSTALLER_RELEASE_TAG,
  INSTALLER_RELEASE_URL,
  OFFICIAL_INSTALLERS,
  canonicalInstallerPageUrl,
  isOfficialInstallerAsset,
  officialInstallerNames,
  officialInstallerUrl,
} from "../scripts/release/assets.mjs";
import {
  buildDownloadSnapshot,
  markdown,
  updateHistory,
  updateReadmeCounts,
} from "../scripts/metrics/release-downloads.mjs";

const asset = (name: string, count: number) => ({
  name,
  download_count: count,
  size: 10,
  browser_download_url: `https://github.com/Sergey-Bar/Penny/releases/download/x/${name}`,
});
const releases = [
  {
    tag_name: "v2.0.0-rc.1",
    prerelease: true,
    draft: false,
    published_at: "2026-01-01T00:00:00Z",
    assets: [asset("Penny-2.0.0-rc.1-installer-win32-x64.exe", 5)],
  },
  {
    tag_name: "v1.2.0",
    prerelease: false,
    draft: false,
    published_at: "2026-02-01T00:00:00Z",
    assets: [
      asset("Penny-1.2.0-installer-win32-x64.exe", 3),
      asset("Penny-1.2.0-server-win32-x64.tar.zst", 20),
      asset("update-manifest.json", 11),
      asset("SHA256SUMS.txt", 9),
    ],
  },
  {
    tag_name: INSTALLER_RELEASE_TAG,
    prerelease: false,
    draft: false,
    published_at: "2026-03-01T00:00:00Z",
    assets: [
      asset(OFFICIAL_INSTALLERS.win, 7),
      asset(OFFICIAL_INSTALLERS.deb, 2),
      asset(OFFICIAL_INSTALLERS.tar, 1),
      asset("SHA256SUMS.txt", 40),
      asset("SHA256SUMS.txt.sig", 40),
      asset("Penny-installer-v1.sbom.cdx.json", 4),
    ],
  },
];

describe("canonical installer-v1 contract", () => {
  it("exposes one fixed, non-latest release page and exactly three official installer names", () => {
    expect(INSTALLER_RELEASE_TAG).toBe("installer-v1");
    expect(INSTALLER_RELEASE_URL).toBe(
      "https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1",
    );
    expect(canonicalInstallerPageUrl()).toBe(INSTALLER_RELEASE_URL);
    expect(officialInstallerNames().sort()).toEqual([
      "Penny-Installer-linux-x64.deb",
      "Penny-Installer-linux-x64.tar.gz",
      "Penny-Installer-win32-x64.exe",
    ]);
    expect(isOfficialInstallerAsset("Penny-Installer-win32-x64.exe")).toBe(true);
    expect(isOfficialInstallerAsset("Penny-1.2.0-installer-win32-x64.exe")).toBe(false);
    expect(officialInstallerUrl("Sergey-Bar/Penny", OFFICIAL_INSTALLERS.deb)).toBe(
      "https://github.com/Sergey-Bar/Penny/releases/download/installer-v1/Penny-Installer-linux-x64.deb",
    );
    expect(() => officialInstallerUrl("Sergey-Bar/Penny", "Penny-Setup-1.2.0.exe")).toThrow();
    expect(() => officialInstallerUrl("other/repo", OFFICIAL_INSTALLERS.win)).toThrow();
  });

  it("counts only the three installer-v1 assets and keeps historical installers as an archive figure", () => {
    const data = buildDownloadSnapshot(releases, new Date("2026-12-29T06:00:00Z"));
    expect(data.totalDownloads).toBe(10);
    expect(data.archiveDownloads).toBe(8);
    expect(data.byPlatform).toEqual({ "win32-x64": 7, "linux-x64": 3 });
    expect(data.byKind).toEqual({ exe: 7, deb: 2, "tar.gz": 1 });
    expect(data.canonicalRelease).toEqual({
      tag: INSTALLER_RELEASE_TAG,
      url: INSTALLER_RELEASE_URL,
      publishedAt: "2026-03-01T00:00:00Z",
    });
    const fixed = data.releases.find(
      (release: { tag: string }) => release.tag === INSTALLER_RELEASE_TAG,
    );
    expect(fixed.canonical).toBe(true);
    expect(fixed.downloads).toBe(10);
    expect(fixed.archiveDownloads).toBe(0);
    expect(
      fixed.assets.find((entry: { name: string }) => entry.name === "SHA256SUMS.txt").canonical,
    ).toBe(false);
    const legacy = data.releases.find((release: { tag: string }) => release.tag === "v1.2.0");
    expect(legacy.downloads).toBe(0);
    expect(legacy.archiveDownloads).toBe(3);
    const text = markdown(data);
    expect(text).toContain("installer-v1` only:** 10");
    expect(text).toContain(INSTALLER_RELEASE_URL);
    expect(text).toContain("Historical installer downloads (internal archive");
    expect(text).not.toContain("total downloads");
  });

  it("writes one history entry per date with the canonical total", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-history-"));
    const file = path.join(dir, "downloads-history.json");
    try {
      const first = buildDownloadSnapshot(releases, new Date("2026-12-29T06:00:00Z"));
      updateHistory(file, first);
      const second = buildDownloadSnapshot(
        [
          { ...releases[2], assets: [asset(OFFICIAL_INSTALLERS.win, 11)] },
          releases[1],
          releases[0],
        ],
        new Date("2026-12-29T18:00:00Z"),
      );
      updateHistory(file, second);
      const history = JSON.parse(fs.readFileSync(file, "utf8"));
      expect(history).toHaveLength(1);
      expect(history[0]).toEqual({
        date: "2026-12-29",
        total: 11,
        byPlatform: { "win32-x64": 11 },
        byKind: { exe: 11 },
        archiveTotal: 8,
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refreshes the generated count blocks in both READMEs", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-readme-"));
    const he = path.join(dir, "README.md");
    const en = path.join(dir, "README.en.md");
    const block =
      "<!-- installer-downloads:start -->\n**old:** 1\n<!-- installer-downloads:end -->\n";
    fs.writeFileSync(he, `# he\n\n${block}`);
    fs.writeFileSync(en, `# en\n\n${block}`);
    try {
      const data = buildDownloadSnapshot(releases, new Date("2026-12-29T06:00:00Z"));
      const changed = updateReadmeCounts([he, en], data);
      expect(changed).toBe(true);
      const heText = fs.readFileSync(he, "utf8");
      const enText = fs.readFileSync(en, "utf8");
      expect(heText).toContain("**הורדות מתקין (לא התקנות):** 10");
      expect(enText).toContain("**Installer downloads (not installs):** 10");
      expect(heText).toContain(INSTALLER_RELEASE_URL);
      expect(enText).toContain(INSTALLER_RELEASE_URL);
      expect(updateReadmeCounts([he, en], data)).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps application releases free of installer packaging and freezes installer-v1 non-latest", () => {
    const release = fs.readFileSync(".github/workflows/release.yml", "utf8");
    expect(release).not.toContain("Penny-Installer-win32-x64.exe");
    expect(release).not.toContain("Penny-Installer-linux-x64.deb");
    expect(release).not.toContain("Penny-Installer-linux-x64.tar.gz");
    expect(release).not.toContain("--bin penny-installer");
    expect(release).not.toContain("thin-installers-");
    expect(release).toContain("--bin penny-launcher");
    expect(release).toContain("cargo test --manifest-path launcher/Cargo.toml");
    expect(release).toContain("verify-release.mjs --smoke");

    const installer = fs.readFileSync(".github/workflows/installer-release.yml", "utf8");
    expect(installer).toContain("workflow_dispatch");
    expect(installer).toContain("installer-v1");
    expect(installer).toContain("--latest=false");
    expect(installer).toContain("environment: installer-release");
    expect(installer).toContain("verify-release.mjs --installer");
    expect(installer).toContain("verify-release.mjs --smoke-installer");
    expect(installer).toContain("already exists");
    expect(installer.replaceAll("--latest=false", "")).not.toMatch(
      /gh release edit[^\n]*--latest(?:\s|$)/,
    );
    expect(installer).not.toMatch(/Penny-Setup-|\.dmg|macos-latest|darwin/);
  });

  it("points every website locale and both READMEs at the single canonical page", () => {
    for (const file of ["README.md", "README.en.md"]) {
      const text = fs.readFileSync(file, "utf8");
      expect(text).toContain(INSTALLER_RELEASE_URL);
      expect(text).not.toMatch(/releases\/(?:latest\/)?download\/Penny-Installer-/);
      expect(text).not.toMatch(/releases\/(?:latest\/)?download\/SHA256SUMS/);
    }
    for (const file of [
      "website/features.html",
      "website/en/features.html",
      "website/ru/features.html",
      "website/fr/features.html",
      "website/install.html",
      "website/en/install.html",
      "website/ru/install.html",
      "website/fr/install.html",
    ]) {
      const html = fs.readFileSync(file, "utf8");
      expect(html, file).toContain(INSTALLER_RELEASE_URL);
      expect(html, file).not.toContain("releases/latest/download/");
      expect(html, file).not.toContain("Penny-Setup-");
      expect(html, file).not.toMatch(/Penny-\d+\.\d+\.\d+-installer-/);
    }
  });

  it("verify-release refuses an application release directory that contains an installer asset", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-verify-"));
    try {
      fs.writeFileSync(path.join(dir, OFFICIAL_INSTALLERS.win), "not-a-pe");
      const result = spawnSync(
        process.execPath,
        ["scripts/release/verify-release.mjs", "--dir", dir, "--version", "5.0.0"],
        { encoding: "utf8" },
      );
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain("must not publish an installer");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("verify-release --installer requires all three fixed installers and nothing else", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-verify-installer-"));
    try {
      const result = spawnSync(
        process.execPath,
        ["scripts/release/verify-release.mjs", "--installer", "--dir", dir],
        { encoding: "utf8" },
      );
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain("installer release is missing");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
