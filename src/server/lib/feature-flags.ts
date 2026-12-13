import "server-only";

import { featureFlag, resolveFeatureFlag, type FeatureFlag } from "@/lib/feature-flag-registry";
import { getWorkspaceSetting, setWorkspaceSetting } from "@/server/db/queries/settings";

export type { FeatureFlag } from "@/lib/feature-flag-registry";
export { FEATURE_FLAGS, FEATURE_FLAG_IDS, featureFlag } from "@/lib/feature-flag-registry";

/** Autopilot's Today landing is opt-in; the existing dashboard stays the default home. */
export const isAutopilotEnabled = () =>
  process.env.PENNY_AUTOPILOT === "1" || process.env.PENNY_AUTOPILOT === "true";

/** A workspace setting wins over the environment; both win over the registry default. */
export function isFeatureEnabled(workspaceId: number, flag: FeatureFlag): boolean {
  const stored = getWorkspaceSetting(workspaceId, `flag_${flag}`);
  if (stored === "true") return true;
  if (stored === "false") return false;
  const definition = featureFlag(flag);
  return resolveFeatureFlag(process.env[definition.env], definition.default);
}

export function setFeatureEnabled(workspaceId: number, flag: FeatureFlag, enabled: boolean): void {
  setWorkspaceSetting(workspaceId, `flag_${flag}`, enabled ? "true" : "false");
}
