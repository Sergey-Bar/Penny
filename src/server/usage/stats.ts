import "server-only";

import crypto from "node:crypto";
import pkg from "../../../package.json";
import { pennyEnv } from "@/lib/legacy-names";
import { utcDay } from "@/lib/dates";
import { fetchExternal } from "@/server/lib/fetch-external";
import {
  deleteGlobalSetting,
  getGlobalSetting,
  setGlobalSetting,
} from "@/server/db/queries/settings";
import { installKind, type InstallKind } from "@/server/update/check";
import { isDemoMode } from "@/server/demo/mode";

const MAX_URL_LENGTH = 512;
const ONE_HOUR = 60 * 60 * 1000;
const INSTALL_ID_RE = /^[a-f0-9]{32}$/;

/** A down collector must not be hit again on every mount. Reset only in tests. */
let lastAttemptAt = 0;

export interface UsagePayload {
  schema: 1;
  installId: string;
  version: string;
  install: InstallKind;
  firstRun: boolean;
}

export interface UsageActivityOptions {
  /** Test hook: no real network in unit tests. */
  fetchFn?: typeof fetchExternal;
  /** Test hook: a fixed clock for the UTC day and the one-hour attempt guard. */
  now?: () => Date;
}

/** The collector URL, only when it is a plain HTTPS endpoint. Empty means the feature is unavailable. */
function usageStatsUrl(): string | null {
  const raw = pennyEnv("USAGE_STATS_URL")?.trim();
  if (!raw || raw.length > MAX_URL_LENGTH) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** A build can report at all: a valid URL, not the demo, not killed by the environment. */
export function usageStatsAvailable(): boolean {
  return !isDemoMode() && pennyEnv("USAGE_STATS") !== "0" && usageStatsUrl() !== null;
}

export const usageNoticeSeen = (): boolean => getGlobalSetting("usage_notice_seen") === "1";

export const markUsageNoticeSeen = (): void => setGlobalSetting("usage_notice_seen", "1");

/** Sending stays off until the notice is seen; absent usage_stats means on after the notice. */
export const usageStatsEnabled = (): boolean =>
  usageStatsAvailable() && usageNoticeSeen() && getGlobalSetting("usage_stats") !== "off";

export const setUsageStatsEnabled = (on: boolean): void =>
  setGlobalSetting("usage_stats", on ? "on" : "off");

/** Clears the day and first-run markers, so the next heartbeat looks like a new install. */
export function resetUsageIdentity(): void {
  setGlobalSetting("usage_install_id", newInstallId());
  deleteGlobalSetting("usage_first_run_sent");
  deleteGlobalSetting("usage_last_sent_day");
  lastAttemptAt = 0;
}

/** Test hook: forget the in-memory one-hour guard. */
export function resetUsageAttemptGuard(): void {
  lastAttemptAt = 0;
}

function newInstallId(): string {
  return crypto.randomBytes(16).toString("hex");
}

/** A random ID made on this machine; never derived from hardware, account or household data. */
function installId(): string {
  const stored = getGlobalSetting("usage_install_id");
  if (stored && INSTALL_ID_RE.test(stored)) return stored;
  const id = newInstallId();
  setGlobalSetting("usage_install_id", id);
  return id;
}

const currentInstallKind = (): InstallKind => installKind(pennyEnv("INSTALL"));

/** The complete payload. It carries exactly these five fields and nothing else. */
export function buildPayload(): UsagePayload {
  return {
    schema: 1,
    installId: installId(),
    version: pkg.version,
    install: currentInstallKind(),
    firstRun: getGlobalSetting("usage_first_run_sent") !== "1",
  };
}

/**
 * Sends at most one heartbeat per install per UTC day, and only after the notice.
 * A failure advances nothing: the next open may try again after the guard.
 */
export async function recordUsageActivity(options: UsageActivityOptions = {}): Promise<boolean> {
  if (!usageStatsEnabled()) return false;

  const now = options.now?.() ?? new Date();
  const day = utcDay(now);
  if (getGlobalSetting("usage_last_sent_day") === day) return false;

  const nowMs = now.getTime();
  if (nowMs - lastAttemptAt < ONE_HOUR) return false;

  const url = usageStatsUrl();
  if (!url) return false;

  lastAttemptAt = nowMs;
  const payload = buildPayload();
  try {
    const response = await (options.fetchFn ?? fetchExternal)(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Penny-Stats": "1",
        },
        body: JSON.stringify(payload),
      },
      10_000,
    );
    if (!response.ok) return false;
    setGlobalSetting("usage_last_sent_day", day);
    setGlobalSetting("usage_first_run_sent", "1");
    return true;
  } catch {
    // Silent by design: no retry loop, no payload in the logs.
    return false;
  }
}
