import "server-only";
import pkg from "../../../package.json";
import { pennyEnv } from "@/lib/legacy-names";
import {
  checkForUpdate,
  HOW_TO_UPDATE,
  installKind,
  type InstallKind,
  type UpdateInfo,
} from "./check";
import { isDemoMode } from "@/server/demo/mode";
import { getGlobalSetting, setGlobalSetting } from "@/server/db/queries/settings";
import { compareSemver } from "@/lib/version";

const SIX_HOURS = 6 * 60 * 60 * 1000;
/** The version and channel the cached answer was checked from, so a rebuilt app never reuses a stale answer. */
let cache: { at: number; current: string; channel: UpdateChannel; info: UpdateInfo | null } | null =
  null;

/** Test hook: forget the six-hour memo so each case starts from a clean check. */
export function resetUpdateCache(): void {
  cache = null;
}

// The demo asks no outside service, GitHub included, even if someone sets UPDATE_CHECK=1.
/** Stable is the default; beta is opt-in and includes GitHub pre-releases. */
export type UpdateChannel = "stable" | "beta";
export const updateChannelSetting = (): UpdateChannel =>
  getGlobalSetting("update_channel") === "beta" ? "beta" : "stable";
export const setUpdateChannelSetting = (channel: UpdateChannel) => {
  setGlobalSetting("update_channel", channel);
  resetUpdateCache();
};

/** The person's own switch (Settings > Privacy), on by default. */
export const updateCheckSetting = () => getGlobalSetting("update_check") !== "off";
export const setUpdateCheckSetting = (on: boolean) =>
  setGlobalSetting("update_check", on ? "on" : "off");
export const updatesEnabled = () =>
  !isDemoMode() && pennyEnv("UPDATE_CHECK") !== "0" && updateCheckSetting();
export const currentInstall = (): InstallKind => installKind(pennyEnv("INSTALL"));

/** The newest release if it is newer than this build; asks GitHub at most every six hours. Off with PENNY_UPDATE_CHECK=0. */
export async function latestUpdate(): Promise<
  (UpdateInfo & { install: InstallKind; howTo: string; channel: UpdateChannel }) | null
> {
  if (!updatesEnabled()) return null;
  const current = pkg.version;
  const channel = updateChannelSetting();
  if (
    !cache ||
    cache.current !== current ||
    cache.channel !== channel ||
    Date.now() - cache.at > SIX_HOURS
  ) {
    cache = {
      at: Date.now(),
      current,
      channel,
      info: await checkForUpdate({
        repo: pennyEnv("UPDATE_REPO") || "Sergey-Bar/Penny",
        current,
        includePrerelease: channel === "beta",
      }),
    };
  }
  const info = cache.info;
  // Never trust a cached or server payload blindly: only a strictly newer version is an update.
  if (!info || info.latest === current || compareSemver(info.latest, current) <= 0) return null;
  const install = currentInstall();
  return {
    current,
    latest: info.latest,
    url: info.url,
    install,
    howTo: HOW_TO_UPDATE[install],
    channel,
  };
}
