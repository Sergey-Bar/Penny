#!/usr/bin/env node
/**
 * Writes website/assets/github.json (the latest application release, the fixed installer release,
 * the installer download counts and the contributors the site shows) and each contributor's
 * picture under website/assets/people/. The pages read both from their own origin, so a visitor's
 * browser never calls GitHub.
 * A failed fetch leaves the last snapshot in place.
 *
 *   node scripts/site/fetch-github.mjs        (GITHUB_TOKEN is optional; it lifts the anonymous rate limit)
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  INSTALLER_RELEASE_TAG,
  INSTALLER_RELEASE_URL,
  REPO,
  installerAssetKind,
  isOfficialInstallerAsset,
  officialInstallerNames,
} from "../release/assets.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const TARGET = path.join(ROOT, "website", "assets", "github.json");
// Coding agents commit under ordinary user accounts, so GitHub lists them as people. They are not contributors here.
const AI_ACCOUNTS = new Set([
  "claude",
  "copilot",
  "codex",
  "cursoragent",
  "devin-ai-integration",
  "google-labs-jules",
  "openhands-agent",
  "sweep-ai",
  "aider",
]);

/** Published download counts from the fixed `installer-v1` release only. */
export function installerDownloadSummary(releases) {
  const fixed = releases.find(
    (release) => release?.tag_name === INSTALLER_RELEASE_TAG && !release.draft,
  );
  const assets = (fixed?.assets ?? []).filter((asset) => isOfficialInstallerAsset(asset.name));
  const byPlatform = {};
  const byKind = {};
  let total = 0;
  for (const asset of assets) {
    const count = Number(asset.download_count) || 0;
    const meta = installerAssetKind(asset.name);
    if (!meta) continue;
    total += count;
    byPlatform[meta.platform] = (byPlatform[meta.platform] ?? 0) + count;
    byKind[meta.kind] = (byKind[meta.kind] ?? 0) + count;
  }
  return {
    release: fixed
      ? {
          tag: INSTALLER_RELEASE_TAG,
          url: INSTALLER_RELEASE_URL,
          publishedAt: fixed.published_at ?? null,
        }
      : null,
    downloads: total,
    byPlatform,
    byKind,
    assets: Object.fromEntries(
      officialInstallerNames().map((name) => {
        const asset = assets.find((entry) => entry.name === name);
        return [
          name,
          asset ? { size: asset.size, downloads: Number(asset.download_count) || 0 } : null,
        ];
      }),
    ),
  };
}

/** The snapshot from GitHub's answers. Throws when an answer is not usable, so a bad fetch never ships. */
export function buildSnapshot(repo, releases, contributors, now = new Date()) {
  if (!Number.isSafeInteger(repo?.stargazers_count)) throw new Error("repo has no star count");
  if (!Array.isArray(releases) || !Array.isArray(contributors))
    throw new Error("releases and contributors must be lists");
  // `releases/latest` resolves to the newest published application release. The fixed installer
  // release is never marked latest and must never be treated as the application version.
  const latest = releases.find(
    (release) =>
      !release.draft && !release.prerelease && release.tag_name !== INSTALLER_RELEASE_TAG,
  );
  if (!latest?.tag_name || !latest.assets?.length) throw new Error("no published release");
  // Downloads count only the three installer assets in the fixed `installer-v1` release.
  // Components, manifests, checksums, source archives, historical and legacy installers are excluded.
  const installer = installerDownloadSummary(releases);
  const people = contributors
    .filter((person) => person.type === "User" && !AI_ACCOUNTS.has(person.login.toLowerCase()))
    .map((person) => ({
      login: person.login,
      avatar: person.avatar_url,
      count: person.contributions,
    }));
  if (!people.length) throw new Error("no contributors");
  const snapshot = {
    generatedAt: now.toISOString(),
    stars: repo.stargazers_count,
    // Installer downloads only: cumulative downloads of the three assets in `installer-v1`,
    // including re-downloads, CI/smoke downloads and mirrors. Not installs or unique users.
    downloads: installer.downloads,
    downloadsByPlatform: installer.byPlatform,
    downloadsByKind: installer.byKind,
    installerRelease: installer.release,
    latest: {
      tag_name: latest.tag_name,
      version: String(latest.tag_name).replace(/^v/, ""),
      // Sizes come from the fixed installer release; links always use the canonical installer page.
      installers: installer.assets,
      assets: latest.assets.map((asset) => ({
        name: asset.name,
        browser_download_url: asset.browser_download_url,
        size: asset.size,
      })),
    },
    contributors: people,
  };
  return snapshot;
}

async function get(pathname) {
  const response = await fetch(`https://api.github.com/repos/${REPO}${pathname}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "penny-site",
      ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${pathname || "/"}`);
  return response.json();
}

/** Saves one contributor's picture next to the site and returns its path from the site root. */
async function savePicture(person) {
  if (!/^[A-Za-z0-9-]+$/.test(person.login)) throw new Error(`unexpected login ${person.login}`);
  const url = new URL(person.avatar);
  if (url.hostname !== "avatars.githubusercontent.com")
    throw new Error(`unexpected host ${url.hostname}`);
  url.searchParams.set("s", "128");
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`picture of ${person.login}: ${response.status}`);
  const ext = { "image/png": "png", "image/jpeg": "jpg" }[response.headers.get("content-type")];
  if (!ext) throw new Error(`picture of ${person.login} is not a png or jpeg`);
  const file = `assets/people/${person.login.toLowerCase()}.${ext}`;
  fs.mkdirSync(path.join(ROOT, "website", "assets", "people"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "website", file), Buffer.from(await response.arrayBuffer()));
  return file;
}

async function main() {
  try {
    const [repo, releases, contributors] = await Promise.all([
      get(""),
      get("/releases?per_page=100"),
      get("/contributors?per_page=100"),
    ]);
    const snapshot = buildSnapshot(repo, releases, contributors);
    for (const person of snapshot.contributors) person.avatar = await savePicture(person);
    fs.writeFileSync(TARGET, `${JSON.stringify(snapshot, null, 2)}\n`);
    // Shields endpoint JSON built from the same fixed-release installer-only count; README uses this
    // instead of GitHub's misleading `/downloads/total` badge (which also counts source archives,
    // SBOMs and components).
    fs.writeFileSync(
      path.join(ROOT, "website", "assets", "downloads-badge.json"),
      `${JSON.stringify(
        {
          schemaVersion: 1,
          label: "installer downloads (not installs)",
          message: String(snapshot.downloads),
          color: "2ea44f",
        },
        null,
        2,
      )}\n`,
    );
    console.log(
      `wrote ${path.relative(ROOT, TARGET)}: latest ${snapshot.latest.tag_name}, installer-v1 downloads ${snapshot.downloads}`,
    );
  } catch (error) {
    console.error(
      `fetch-github: ${error instanceof Error ? error.message : String(error)}; keeping the last snapshot.`,
    );
    process.exit(1);
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) await main();
