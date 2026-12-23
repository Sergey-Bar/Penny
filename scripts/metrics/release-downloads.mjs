#!/usr/bin/env node
/**
 * Internal thin-installer download counts from GitHub release assets. Not published on the site.
 * Downloads are downloads, not installs: re-downloads, CI runs and mirrors all count.
 *
 *   node scripts/metrics/release-downloads.mjs [--json] [--write] [--out=path]
 */
import fs from "node:fs";
import path from "node:path";
import { isThinInstallerAsset } from "../release/assets.mjs";

const REPO = "Sergey-Bar/Penny";
const DEFAULT_OUT = path.join("docs", "metrics", "release-downloads.md");
const args = process.argv.slice(2);
const json = args.includes("--json");
const write = args.includes("--write");
const out = args.find((a) => a.startsWith("--out="))?.slice("--out=".length) || DEFAULT_OUT;

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "penny-metrics",
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};

async function fetchReleases() {
  const response = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100`, {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} ${response.statusText}`);
  const releases = await response.json();
  if (!Array.isArray(releases)) throw new Error("GitHub did not return a release list");
  return releases;
}

const downloads = (release) =>
  (release.assets ?? [])
    .filter((asset) => isThinInstallerAsset(asset.name))
    .reduce((sum, asset) => sum + (Number(asset.download_count) || 0), 0);

const snapshot = (releases) => {
  const rows = releases.map((release) => ({
    tag: release.tag_name,
    publishedAt: release.published_at,
    prerelease: Boolean(release.prerelease),
    downloads: downloads(release),
    assets: (release.assets ?? []).map((asset) => ({
      name: asset.name,
      downloads: Number(asset.download_count) || 0,
      thinInstaller: isThinInstallerAsset(asset.name),
    })),
  }));
  return {
    repo: REPO,
    fetchedAt: new Date().toISOString(),
    totalDownloads: rows.reduce((sum, row) => sum + row.downloads, 0),
    releases: rows,
  };
};

function markdown(data) {
  const caveat =
    "> Downloads count the thin installer assets only. Components, manifests, checksums, source archives\n" +
    "> and legacy installers are excluded. Downloads are downloads, not installs: re-downloads, CI runs\n" +
    "> and mirrors all count. These numbers are internal reporting only and are not published on the website.\n";
  const table = [
    "| Release | Published | Downloads |",
    "| --- | --- | ---: |",
    ...data.releases.map(
      (release) =>
        `| ${release.tag}${release.prerelease ? " (pre)" : ""} | ${(release.publishedAt ?? "").slice(0, 10) || "-"} | ${release.downloads.toLocaleString("en-US")} |`,
    ),
  ].join("\n");
  return [
    "# Release downloads",
    "",
    `Fetched ${data.fetchedAt} from \`${data.repo}\` releases (up to 100).`,
    "",
    caveat,
    "",
    `**Total across the listed releases:** ${data.totalDownloads.toLocaleString("en-US")}`,
    "",
    table,
    "",
  ].join("\n");
}

try {
  const data = snapshot(await fetchReleases());
  if (json) {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
  } else if (write) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, markdown(data));
    console.log(`wrote ${out}`);
  } else {
    console.log(`total downloads across ${data.releases.length} releases: ${data.totalDownloads}`);
    for (const release of data.releases)
      console.log(
        `${release.tag}\t${release.downloads}\t${(release.publishedAt ?? "").slice(0, 10)}`,
      );
  }
} catch (error) {
  console.error(`release-downloads: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
