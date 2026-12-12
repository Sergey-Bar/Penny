import "server-only";

import { fetchExternal } from "@/server/lib/fetch-external";
import { compareSemver, isNewer, parseSemver } from "@/lib/version";

export { isNewer } from "@/lib/version";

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
    const res = await fetchFn(`https://api.github.com/repos/${owner}/${name}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const tag = ((await res.json()) as { tag_name?: string }).tag_name ?? "";
    if (!isNewer(tag, opts.current)) return null;
    return {
      current: opts.current,
      latest: tag.replace(/^v/, ""),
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
    "On Windows, Penny downloads the update itself and asks to restart. On Mac, download the new .dmg from the release page and open it. Your data stays.",
  docker:
    "To update, run the Docker install command again, or scripts/docker/update.sh (scripts\\docker\\update.bat on Windows) in the Penny folder. It backs up your data first and keeps the current version if the new one fails its tests.",
  source: "To update, run git pull and restart Penny.",
};
