import "server-only";

import {
  ProfileConfigError,
  assertCloudConfig,
  cloudConfigIssues,
  profileCapabilities,
  resolveProfileName,
  type CloudUnsupportedFeature,
  type ProfileCapabilities,
  type RuntimeProfile,
} from "@/lib/runtime-profile";
import type { EnvLike } from "@/lib/runtime-profile";
import { CLOUD_UNSUPPORTED } from "@/lib/runtime-profile";

export type { RuntimeProfile, ProfileCapabilities, CloudUnsupportedFeature };
export { CLOUD_UNSUPPORTED, ProfileConfigError };

/** The single typed profile resolver used by server, API and UI. Invalid cloud config fails fast. */
export function runtimeProfile(env: EnvLike = process.env): RuntimeProfile {
  const profile = resolveProfileName(env);
  if (profile === "cloud") assertCloudConfig(env);
  return profile;
}

export function runtimeCapabilities(env: EnvLike = process.env): ProfileCapabilities {
  return profileCapabilities(resolveProfileName(env));
}

export function isCloudProfile(env: EnvLike = process.env): boolean {
  return resolveProfileName(env) === "cloud";
}

export function cloudIssues(env: EnvLike = process.env) {
  return cloudConfigIssues(env);
}

export function unsupportedInCloud(feature: CloudUnsupportedFeature) {
  const info = CLOUD_UNSUPPORTED[feature];
  return {
    ok: false as const,
    status: 501,
    code: info.code,
    message: { en: info.en, he: info.he },
  };
}

export function capabilityAvailable(
  feature: keyof Omit<ProfileCapabilities, "profile">,
  env: EnvLike = process.env,
): boolean {
  return runtimeCapabilities(env)[feature] === true;
}
