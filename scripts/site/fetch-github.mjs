#!/usr/bin/env node
/**
 * Writes website/assets/github.json (the release, the counts and the contributors the site shows) and each
 * contributor's picture under website/assets/people/. The pages read both from their own origin, so a visitor's
 * browser never calls GitHub.
 * A failed fetch leaves the last snapshot in place.
 *
 *   node scripts/site/fetch-github.mjs        (GITHUB_TOKEN is optional; it lifts the anonymous rate limit)
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const REPO = "Sergey-Bar/Penny";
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

import { isThinInstallerAsset, officialInstallerNames } from "../release/assets.mjs";

/** The snapshot from GitHub's three answers. Throws when an answer is not usable, so a bad fetch never ships. */
export function buildSnapshot(repo, releases, contributors, now = new Date()) {
  if (!Number.isSafeInteger(repo?.stargazers_count)) throw new Error("repo has no star count");
  if (!Array.isArray(releases) || !Array.isArray(contributors))
    throw new Error("releases and contributors must be lists");
  const latest = releases.find((release) => !release.draft && !release.prerelease);
  if (!latest?.tag_name || !latest.assets?.length) throw new Error("no published release");
  // Downloads count the thin installer only, across every release. Components, manifests,
  // checksums, source archives and legacy installers are excluded.
  const installers = releases.flatMap((release) =>
    (release.assets ?? []).filter((asset) => isThinInstallerAsset(asset.name)),
  );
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
    // Installer downloads only (cumulative downloads of installer assets, not installs or users).
    downloads: installers.reduce((sum, asset) => sum + (Number(asset.download_count) || 0), 0),
    latest: {
      tag_name: latest.tag_name,
      version: String(latest.tag_name).replace(/^v/, ""),
      installers: Object.fromEntries(
        officialInstallerNames().map((name) => {
          const asset = (latest.assets ?? []).find((entry) => entry.name === name);
          return [name, asset ? { size: asset.size, url: asset.browser_download_url } : null];
        }),
      ),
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
    // Shields endpoint JSON built from the same installer-only count; README uses this instead of
    // GitHub's misleading `/downloads/total` badge (which also counts source archives and SBOMs).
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
    console.log(`wrote ${path.relative(ROOT, TARGET)}: ${snapshot.latest.tag_name}`);
  } catch (error) {
    console.error(
      `fetch-github: ${error instanceof Error ? error.message : String(error)}; keeping the last snapshot.`,
    );
    process.exit(1);
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) await main();
