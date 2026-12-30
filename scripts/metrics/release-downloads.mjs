#!/usr/bin/env node
/**
 * Thin-installer download counts from GitHub release assets.
 *
 * The published number is the sum of GitHub `download_count` on the three fixed installer assets
 * in the `installer-v1` release only. A count is a download of an installer asset (.exe / .deb /
 * .tar.gz), not an install or a unique user: re-downloads, CI/smoke runs and mirrors all count.
 * Components, manifests, checksums, SBOM, source archives, legacy NSIS/DMG files and historical
 * per-release installers never contribute to the public total; historical installer downloads are
 * kept as an internal archive figure only.
 *
 *   node scripts/metrics/release-downloads.mjs [--json] [--write] [--out=path]
 *     [--history=docs/metrics/downloads-history.json] [--readme]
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
} from "../release/assets.mjs";

const DEFAULT_OUT = path.join("docs", "metrics", "release-downloads.md");
const README_MARKERS = {
  start: "<!-- installer-downloads:start -->",
  end: "<!-- installer-downloads:end -->",
};

const args = process.argv.slice(2);
const json = args.includes("--json");
const write = args.includes("--write");
const readme = args.includes("--readme");
const out = args.find((a) => a.startsWith("--out="))?.slice("--out=".length) || DEFAULT_OUT;
const historyPath =
  args.find((a) => a.startsWith("--history="))?.slice("--history=".length) || null;

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "penny-metrics",
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};

/** Fetches every published release page (up to 100 per page). */
export async function fetchReleases(fetchImpl = fetch) {
  const releases = [];
  for (let page = 1; page <= 10; page++) {
    const response = await fetchImpl(
      `https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`,
      { headers, signal: AbortSignal.timeout(15_000) },
    );
    if (!response.ok) throw new Error(`GitHub answered ${response.status} ${response.statusText}`);
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error("GitHub did not return a release list");
    releases.push(...batch);
    if (batch.length < 100) break;
  }
  return releases;
}

export function buildDownloadSnapshot(releases, now = new Date()) {
  const fixed = releases.find(
    (release) => release?.tag_name === INSTALLER_RELEASE_TAG && !release.draft,
  );
  const rows = releases.map((release) => {
    const fixedRelease = release.tag_name === INSTALLER_RELEASE_TAG;
    const assets = (release.assets ?? []).map((asset) => {
      const meta = installerAssetKind(asset.name);
      const canonical = fixedRelease && isOfficialInstallerAsset(asset.name);
      return {
        name: asset.name,
        downloads: Number(asset.download_count) || 0,
        thinInstaller: Boolean(meta),
        canonical,
        ...(meta ? { platform: meta.platform, kind: meta.kind } : {}),
      };
    });
    return {
      tag: release.tag_name,
      publishedAt: release.published_at,
      prerelease: Boolean(release.prerelease),
      canonical: fixedRelease,
      downloads: assets
        .filter((asset) => asset.canonical)
        .reduce((sum, asset) => sum + asset.downloads, 0),
      archiveDownloads: assets
        .filter((asset) => asset.thinInstaller && !asset.canonical)
        .reduce((sum, asset) => sum + asset.downloads, 0),
      assets,
    };
  });
  const byPlatform = {};
  const byKind = {};
  const canonicalAssets = rows.flatMap((row) => row.assets.filter((asset) => asset.canonical));
  for (const asset of canonicalAssets) {
    byPlatform[asset.platform] = (byPlatform[asset.platform] ?? 0) + asset.downloads;
    byKind[asset.kind] = (byKind[asset.kind] ?? 0) + asset.downloads;
  }
  const totalDownloads = rows.reduce((sum, row) => sum + row.downloads, 0);
  const archiveDownloads = rows.reduce((sum, row) => sum + row.archiveDownloads, 0);
  return {
    repo: REPO,
    fetchedAt: now.toISOString(),
    date: now.toISOString().slice(0, 10),
    canonicalRelease: {
      tag: INSTALLER_RELEASE_TAG,
      url: INSTALLER_RELEASE_URL,
      publishedAt: fixed?.published_at ?? null,
    },
    totalDownloads,
    archiveDownloads,
    byPlatform,
    byKind,
    releases: rows,
  };
}

export function markdown(data) {
  const caveat =
    "> The published number is the sum of GitHub `download_count` on the three installer assets\n" +
    "> in the fixed `installer-v1` release only (`.exe`, `.deb`, `.tar.gz`). Components, manifests,\n" +
    "> checksums, source archives, SBOM files, legacy NSIS/DMG installers and historical per-release\n" +
    "> installers are excluded from the published total; historical installer downloads appear only as\n" +
    "> an internal archive figure. A download is not an install: re-downloads, CI/smoke runs and\n" +
    "> mirrors all count. The website and README show the same fixed-release sum labeled\n" +
    '> "installer downloads (not installs)".\n';
  const table = [
    "| Release | Published | Canonical downloads | Archive downloads |",
    "| --- | --- | ---: | ---: |",
    ...data.releases.map(
      (release) =>
        `| ${release.tag}${release.prerelease ? " (pre)" : ""} | ${(release.publishedAt ?? "").slice(0, 10) || "-"} | ${release.downloads.toLocaleString("en-US")} | ${release.archiveDownloads.toLocaleString("en-US")} |`,
    ),
  ].join("\n");
  const platforms = Object.entries(data.byPlatform)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([platform, count]) => `| ${platform} | ${count.toLocaleString("en-US")} |`)
    .join("\n");
  const kinds = Object.entries(data.byKind)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([kind, count]) => `| ${kind} | ${count.toLocaleString("en-US")} |`)
    .join("\n");
  return [
    "# Release downloads",
    "",
    `Fetched ${data.fetchedAt} from \`${data.repo}\` releases.`,
    "",
    caveat,
    `**Installer downloads (not installs), \`${INSTALLER_RELEASE_TAG}\` only:** ${data.totalDownloads.toLocaleString("en-US")}`,
    "",
    `Canonical release page: ${INSTALLER_RELEASE_URL}`,
    "",
    "## By platform (canonical)",
    "",
    "| Platform | Downloads |",
    "| --- | ---: |",
    platforms || "| - | 0 |",
    "",
    "## By file type (canonical)",
    "",
    "| Type | Downloads |",
    "| --- | ---: |",
    kinds || "| - | 0 |",
    "",
    "## By release",
    "",
    table,
    "",
    `**Historical installer downloads (internal archive, excluded from the published total):** ${data.archiveDownloads.toLocaleString("en-US")}`,
    "",
  ].join("\n");
}

/** Appends today's canonical totals to the history file (one entry per UTC date). */
export function updateHistory(file, data) {
  let history = [];
  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      if (Array.isArray(parsed)) history = parsed;
    } catch {
      history = [];
    }
  }
  const entry = {
    date: data.date,
    total: data.totalDownloads,
    byPlatform: data.byPlatform,
    byKind: data.byKind,
    archiveTotal: data.archiveDownloads,
  };
  history = history.filter((row) => row.date !== entry.date);
  history.push(entry);
  history.sort((a, b) => a.date.localeCompare(b.date));
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(history, null, 2)}\n`);
  return history;
}

function readmeBlock(file, data) {
  const hebrew = path.basename(file) === "README.md";
  const label = hebrew ? "הורדות מתקין (לא התקנות)" : "Installer downloads (not installs)";
  const note = hebrew
    ? `\`${INSTALLER_RELEASE_TAG}\` בלבד · כולל הורדות חוזרות, CI ומראות · לא התקנות`
    : `\`${INSTALLER_RELEASE_TAG}\` only · includes re-downloads, CI and mirrors · not installs`;
  return `${README_MARKERS.start}\n**${label}:** ${data.totalDownloads.toLocaleString("en-US")} · ${note} · [${INSTALLER_RELEASE_URL.replace("https://", "")}](${INSTALLER_RELEASE_URL})\n${README_MARKERS.end}`;
}

/** Replaces the generated count block in README.md and README.en.md. Returns true when changed. */
export function updateReadmeCounts(files, data) {
  let changed = false;
  for (const file of files) {
    if (!fs.existsSync(file)) throw new Error(`README not found: ${file}`);
    const current = fs.readFileSync(file, "utf8");
    const start = current.indexOf(README_MARKERS.start);
    const end = current.indexOf(README_MARKERS.end);
    if (start < 0 || end < 0 || end < start)
      throw new Error(`README count block missing in ${file}`);
    const next =
      current.slice(0, start) +
      readmeBlock(file, data) +
      current.slice(end + README_MARKERS.end.length);
    if (next !== current) {
      fs.writeFileSync(file, next);
      changed = true;
    }
  }
  return changed;
}

async function main() {
  const data = buildDownloadSnapshot(await fetchReleases());
  if (historyPath) updateHistory(historyPath, data);
  if (write) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, markdown(data));
  }
  if (readme) updateReadmeCounts(["README.md", "README.en.md"], data);
  if (json) {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
  } else if (write) {
    console.log(`wrote ${out}`);
  } else {
    console.log(
      `installer downloads (not installs), ${INSTALLER_RELEASE_TAG} only: ${data.totalDownloads}`,
    );
    for (const release of data.releases)
      console.log(
        `${release.tag}\t${release.downloads}\t${release.archiveDownloads}\t${(release.publishedAt ?? "").slice(0, 10)}`,
      );
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) {
  main().catch((error) => {
    console.error(`release-downloads: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
