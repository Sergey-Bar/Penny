import "server-only";

import { getGlobalSetting } from "@/server/db/queries/settings";
import { msUntilNextSlot } from "@/lib/sync-schedule";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function readSettings(): { enabled: boolean; times: string[] } {
  // On unless the user turned it off: a daily sync at 06:00 keeps the data fresh without a button.
  const enabled = getGlobalSetting("auto_sync_enabled") !== "false";
  const time = getGlobalSetting("auto_sync_time");
  const second = getGlobalSetting("auto_sync_time_2");
  const safeTime = time && TIME_RE.test(time) ? time : "06:00";
  const safeSecond = second && TIME_RE.test(second) ? second : null;
  return { enabled, times: safeSecond ? [safeTime, safeSecond] : [safeTime] };
}

export function getNextRunAt(): string | null {
  const { enabled, times } = readSettings();
  if (!enabled) return null;
  const next = Math.min(...times.map((time) => msUntilNextSlot(time)));
  return new Date(Date.now() + next).toISOString();
}
