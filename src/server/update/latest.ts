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
import { isNewer } from "@/lib/version";

const SIX_HOURS = 6 * 60 * 60 * 1000;
/** The version the cached answer was checked from, so a rebuilt app never reuses a stale answer. */
let cache: { at: number; current: string; info: UpdateInfo | null } | null = null;

/** Test hook: forget the six-hour memo so each case starts from a clean check. */
export function resetUpdateCache(): void {
  cache = null;
}

// The demo asks no outside service, GitHub included, even if someone sets UPDATE_CHECK=1.
/** The person's own switch (Settings > Privacy), on by default. */
export const updateCheckSetting = () => getGlobalSetting("update_check") !== "off";
export const setUpdateCheckSetting = (on: boolean) =>
  setGlobalSetting("update_check", on ? "on" : "off");
export const updatesEnabled = () =>
  !isDemoMode() && pennyEnv("UPDATE_CHECK") !== "0" && updateCheckSetting();
export const currentInstall = (): InstallKind => installKind(pennyEnv("INSTALL"));

/** The newest release if it is newer than this build; asks GitHub at most every six hours. Off with PENNY_UPDATE_CHECK=0. */
export async function latestUpdate(): Promise<
  (UpdateInfo & { install: InstallKind; howTo: string }) | null
> {
  if (!updatesEnabled()) return null;
  const current = pkg.version;
  if (!cache || cache.current !== current || Date.now() - cache.at > SIX_HOURS) {
    cache = {
      at: Date.now(),
      current,
      info: await checkForUpdate({
        repo: pennyEnv("UPDATE_REPO") || "Sergey-Bar/Penny",
        current,
      }),
    };
  }
  const info = cache.info;
  // Never trust a cached or server payload blindly: only a strictly newer, plain version is an update.
  if (!info || info.latest === current || !isNewer(info.latest, current)) return null;
  const install = currentInstall();
  return {
    current,
    latest: info.latest,
    url: info.url,
    install,
    howTo: HOW_TO_UPDATE[install],
  };
}
