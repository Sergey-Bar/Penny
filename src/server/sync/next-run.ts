import "server-only";

import { getGlobalSetting } from "@/server/db/queries/settings";
import { msUntilNextSlot } from "@/lib/sync-schedule";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The scheduler settings are read live, so a changed time or switch needs no restart. */
export function readSettings(): { enabled: boolean; time: string } {
  // On unless the user turned it off: a daily sync at 06:00 keeps the data fresh without a button.
  const enabled = getGlobalSetting("auto_sync_enabled") !== "false";
  const time = getGlobalSetting("auto_sync_time");
  const safeTime = time && TIME_RE.test(time) ? time : "06:00";
  return { enabled, time: safeTime };
}

/** The next scheduled run, or null when automatic sync is off. */
export function getNextRunAt(): string | null {
  const { enabled, time } = readSettings();
  return enabled ? new Date(Date.now() + msUntilNextSlot(time)).toISOString() : null;
}
