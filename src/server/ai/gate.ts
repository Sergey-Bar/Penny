import "server-only";

import { getGlobalSetting } from "@/server/db/queries/settings";

/**
 * The single kill-switch check every AI entry point uses. Both the env var and the stored setting
 * stop a call before a provider is built or a request leaves this machine.
 */
export function isPipKillSwitch(): boolean {
  if (process.env.PENNY_PIP_KILL === "1" || process.env.PENNY_PIP_KILL === "true") return true;
  return getGlobalSetting("pip_kill_switch") === "on";
}
