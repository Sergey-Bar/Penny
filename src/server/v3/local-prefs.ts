import "server-only";

import fs from "node:fs";
import path from "node:path";
import { dataDir } from "@/server/lib/data-dir";

export interface V3LocalPrefs {
  usageEnabled: boolean;
  usageNoticeSeen: boolean;
  usageInstallId: string | null;
  updateEnabled: boolean;
  updateChannel: "stable" | "beta";
}

const DEFAULTS: V3LocalPrefs = {
  usageEnabled: true,
  usageNoticeSeen: false,
  usageInstallId: null,
  updateEnabled: true,
  updateChannel: "stable",
};

function prefsPath(): string {
  return path.join(dataDir(), "v3-preferences.json");
}

/**
 * Install-level switches kept in a small JSON file (owner-only), never in the legacy SQLite
 * settings table. The v3 runtime serves these through /api/v3/usage and /api/v3/update so a /v3
 * page never opens penny.db.
 */
export function readV3LocalPrefs(): V3LocalPrefs {
  try {
    const parsed = JSON.parse(fs.readFileSync(prefsPath(), "utf8")) as Partial<V3LocalPrefs>;
    return {
      usageEnabled:
        typeof parsed.usageEnabled === "boolean" ? parsed.usageEnabled : DEFAULTS.usageEnabled,
      usageNoticeSeen:
        typeof parsed.usageNoticeSeen === "boolean"
          ? parsed.usageNoticeSeen
          : DEFAULTS.usageNoticeSeen,
      usageInstallId:
        typeof parsed.usageInstallId === "string" && /^[a-f0-9]{32}$/.test(parsed.usageInstallId)
          ? parsed.usageInstallId
          : null,
      updateEnabled:
        typeof parsed.updateEnabled === "boolean" ? parsed.updateEnabled : DEFAULTS.updateEnabled,
      updateChannel: parsed.updateChannel === "beta" ? "beta" : "stable",
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeV3LocalPrefs(patch: Partial<V3LocalPrefs>): V3LocalPrefs {
  const next = { ...readV3LocalPrefs(), ...patch };
  const file = prefsPath();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temp, file);
  return next;
}

/** Pseudonymous usage count availability: a plain HTTPS collector URL, not disabled and not demo. */
export function v3UsageAvailable(): boolean {
  if (process.env.PENNY_USAGE_STATS === "0" || process.env.PENNY_DEMO === "1") return false;
  const raw = process.env.PENNY_USAGE_STATS_URL?.trim();
  if (!raw || raw.length > 512) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function v3UsageState() {
  const prefs = readV3LocalPrefs();
  const available = v3UsageAvailable();
  return {
    enabled: available && prefs.usageNoticeSeen && prefs.usageEnabled,
    available,
    noticeSeen: prefs.usageNoticeSeen,
  };
}
