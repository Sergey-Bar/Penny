import "server-only";

import crypto from "node:crypto";
import { fetchExternal } from "@/server/lib/fetch-external";
import { compareSemver, isNewer, parseSemver } from "@/lib/version";

export { isNewer } from "@/lib/version";

/** The Ed25519 release key that signs update-manifest.json (same key as SHA256SUMS.txt). */
export const UPDATE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAxlqDh/xduGeEfPRwYB/L+jp/Kn8Y+yFz5FK6XoBcesU=
-----END PUBLIC KEY-----`;

/** Verifies the detached signature over the manifest bytes before trusting the version. */
export function verifyManifestSignature(
  manifestText: string,
  signatureB64: string,
  publicKey = UPDATE_PUBLIC_KEY,
): boolean {
  try {
    return crypto.verify(
      null,
      Buffer.from(manifestText),
      publicKey,
      Buffer.from(String(signatureB64).trim(), "base64"),
    );
  } catch {
    return false;
  }
}

export interface UpdateInfo {
  /** Version this build runs, e.g. "0.2.0". */
  current: string;
  /** Newest published release, e.g. "0.3.0". */
  latest: string;
  /** The release page (notes and the installer download). */
  url: string;
}

// GitHub owners are letters, digits and hyphens; repo names may also use dots and underscores.
const OWNER = /^[A-Za-z0-9-]+$/;
const NAME = /^[A-Za-z0-9._-]+$/;

/**
 * Compares the running version with the newest GitHub release of the repo.
 * Only reads public release metadata; nothing about the user is sent. Returns null when up to date or unknown.
 */
export async function checkForUpdate(opts: {
  repo: string;
  current: string;
  /** Opt-in beta channel: includes pre-releases and compares with full semver precedence. */
  includePrerelease?: boolean;
  fetchFn?: typeof fetch;
  /** Test hook: override the release verification key. */
  publicKey?: string;
}): Promise<UpdateInfo | null> {
  const [owner, name, ...rest] = opts.repo.split("/");
  if (
    rest.length ||
    !owner ||
    !name ||
    !OWNER.test(owner) ||
    !NAME.test(name) ||
    !parseSemver(opts.current)
  )
    return null;
  const fetchFn = opts.fetchFn ?? fetchExternal;
  const releaseUrl = (tag: string) =>
    `https://github.com/${owner}/${name}/releases/tag/${encodeURIComponent(tag)}`;
  try {
    if (opts.includePrerelease) {
      const res = await fetchFn(
        `https://api.github.com/repos/${owner}/${name}/releases?per_page=30`,
        {
          headers: { Accept: "application/vnd.github+json" },
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (!res.ok) return null;
      const releases = (await res.json()) as {
        tag_name?: string;
        draft?: boolean;
        html_url?: string;
      }[];
      if (!Array.isArray(releases)) return null;
      let best: { tag: string; url: string } | null = null;
      for (const release of releases) {
        const tag = release.tag_name;
        if (release.draft || !tag || compareSemver(tag, opts.current) <= 0) continue;
        if (!best || compareSemver(tag, best.tag) > 0) {
          best = { tag, url: release.html_url || releaseUrl(tag) };
        }
      }
      if (!best) return null;
      return {
        current: opts.current,
        latest: best.tag.replace(/^v/, ""),
        url: best.url,
      };
    }
    // Stable channel: read the signed update manifest straight from the latest release asset.
    // No GitHub API call, no rate limit and no unauthenticated release metadata.
    const base = `https://github.com/${owner}/${name}/releases/latest/download`;
    const manifestRes = await fetchFn(`${base}/update-manifest.json`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!manifestRes.ok) return null;
    const manifestText = await manifestRes.text();
    const sigRes = await fetchFn(`${base}/update-manifest.json.sig`, {
      headers: { Accept: "text/plain" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!sigRes.ok) return null;
    const signature = await sigRes.text();
    if (!verifyManifestSignature(manifestText, signature, opts.publicKey ?? UPDATE_PUBLIC_KEY))
      return null;
    let manifest: { version?: unknown; tag?: unknown; schema?: unknown };
    try {
      manifest = JSON.parse(manifestText) as { version?: unknown; tag?: unknown; schema?: unknown };
    } catch {
      return null;
    }
    if (manifest.schema !== 1 || typeof manifest.version !== "string") return null;
    const tag = typeof manifest.tag === "string" ? manifest.tag : `v${manifest.version}`;
    if (!isNewer(tag, opts.current)) return null;
    return {
      current: opts.current,
      latest: manifest.version,
      url: releaseUrl(tag),
    };
  } catch {
    return null;
  }
}

/** Sends one message per new version; a later check that finds the same version stays quiet. */
export function createUpdateNotifier(send: (text: string) => Promise<void>, howTo: string) {
  let notified: string | null = null;
  return async (info: UpdateInfo) => {
    if (info.latest === notified) return;
    notified = info.latest;
    await send(
      `A new version of Penny is available (${info.current} -> ${info.latest}).\nWhat's new: ${info.url}\n${howTo}`,
    );
  };
}

/** How this copy was installed, set by the desktop shell and the Docker image. */
export type InstallKind = "desktop" | "docker" | "source";
export const installKind = (v: string | undefined): InstallKind =>
  v === "desktop" || v === "docker" ? v : "source";

export const HOW_TO_UPDATE: Record<InstallKind, string> = {
  desktop:
    "On Windows and Linux, Penny downloads the update itself from the signed manifest and asks to restart. Your data stays.",
  docker:
    "To update, run the Docker install command again, or scripts/docker/update.sh (scripts\\docker\\update.bat on Windows) in the Penny folder. It backs up your data first and keeps the current version if the new one fails its tests.",
  source: "To update, run git pull and restart Penny.",
};
