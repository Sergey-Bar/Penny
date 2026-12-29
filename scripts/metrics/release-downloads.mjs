#!/usr/bin/env node
/**
 * Internal thin-installer download counts from GitHub release assets.
 * A count is a download of an installer asset (.exe / .deb / .tar.gz), not an install or a unique
 * user: re-downloads, CI runs and mirrors all count. Components, manifests, checksums, SBOM,
 * source archives and legacy NSIS/DMG files are excluded.
 *
 *   node scripts/metrics/release-downloads.mjs [--json] [--write] [--out=path]
 *     [--history=docs/metrics/downloads-history.json]
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { installerAssetKind } from "../release/assets.mjs";

const REPO = "Sergey-Bar/Penny";
const DEFAULT_OUT = path.join("docs", "metrics", "release-downloads.md");
const args = process.argv.slice(2);
const json = args.includes("--json");
const write = args.includes("--write");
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
  const rows = releases.map((release) => {
    const assets = (release.assets ?? []).map((asset) => {
      const meta = installerAssetKind(asset.name);
      return {
        name: asset.name,
        downloads: Number(asset.download_count) || 0,
        thinInstaller: Boolean(meta),
        ...(meta ? { platform: meta.platform, kind: meta.kind } : {}),
      };
    });
    return {
      tag: release.tag_name,
      publishedAt: release.published_at,
      prerelease: Boolean(release.prerelease),
      downloads: assets
        .filter((asset) => asset.thinInstaller)
        .reduce((sum, asset) => sum + asset.downloads, 0),
      assets,
    };
  });
  const byPlatform = {};
  const byKind = {};
  for (const row of rows) {
    for (const asset of row.assets) {
      if (!asset.thinInstaller) continue;
      byPlatform[asset.platform] = (byPlatform[asset.platform] ?? 0) + asset.downloads;
      byKind[asset.kind] = (byKind[asset.kind] ?? 0) + asset.downloads;
    }
  }
  const totalDownloads = rows.reduce((sum, row) => sum + row.downloads, 0);
  return {
    repo: REPO,
    fetchedAt: now.toISOString(),
    date: now.toISOString().slice(0, 10),
    totalDownloads,
    byPlatform,
    byKind,
    releases: rows,
  };
}

export function markdown(data) {
  const caveat =
    "> Downloads count installed assets only: the thin installer `.exe`, `.deb` and `.tar.gz`\n" +
    "> (including historical versioned installer names). Components, manifests, checksums, source\n" +
    "> archives, SBOM files and legacy NSIS/DMG installers are excluded. A download is not an\n" +
    "> install: re-downloads, CI runs and mirrors all count. Internal reporting only; the website\n" +
    '> shows the same GitHub download_count sum as "installer downloads (not installs)".\n';
  const table = [
    "| Release | Published | Downloads |",
    "| --- | --- | ---: |",
    ...data.releases.map(
      (release) =>
        `| ${release.tag}${release.prerelease ? " (pre)" : ""} | ${(release.publishedAt ?? "").slice(0, 10) || "-"} | ${release.downloads.toLocaleString("en-US")} |`,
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
    "",
    `**Total installer downloads:** ${data.totalDownloads.toLocaleString("en-US")}`,
    "",
    "## By platform",
    "",
    "| Platform | Downloads |",
    "| --- | ---: |",
    platforms || "| - | 0 |",
    "",
    "## By file type",
    "",
    "| Type | Downloads |",
    "| --- | ---: |",
    kinds || "| - | 0 |",
    "",
    "## By release",
    "",
    table,
    "",
  ].join("\n");
}

/** Appends today's totals to the history file (one entry per UTC date). */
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
  };
  history = history.filter((row) => row.date !== entry.date);
  history.push(entry);
  history.sort((a, b) => a.date.localeCompare(b.date));
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(history, null, 2)}\n`);
  return history;
}

async function main() {
  const data = buildDownloadSnapshot(await fetchReleases());
  if (historyPath) updateHistory(historyPath, data);
  if (write) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, markdown(data));
  }
  if (json) {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
  } else if (write) {
    console.log(`wrote ${out}`);
  } else {
    console.log(
      `total installer downloads across ${data.releases.length} releases: ${data.totalDownloads}`,
    );
    for (const release of data.releases)
      console.log(
        `${release.tag}\t${release.downloads}\t${(release.publishedAt ?? "").slice(0, 10)}`,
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
