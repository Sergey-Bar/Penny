import "server-only";

import {
  CLOUD_UNSUPPORTED,
  resolveProfileName,
  type CloudUnsupportedFeature,
} from "@/lib/runtime-profile";
import { NextResponse } from "next/server";
import type { EnvLike } from "@/lib/runtime-profile";

/** True only when the configured runtime profile is cloud. */
export function inCloudProfile(env: EnvLike = process.env): boolean {
  try {
    return resolveProfileName(env) === "cloud";
  } catch {
    return false;
  }
}

/** Stable 501 envelope for a feature that deliberately does not run in cloud. */
export function cloudUnsupportedResponse(feature: CloudUnsupportedFeature): NextResponse {
  const info = CLOUD_UNSUPPORTED[feature];
  return NextResponse.json(
    {
      error: info.code,
      code: info.code,
      message: info.en,
      messageHe: info.he,
    },
    { status: 501 },
  );
}

export function cloudGuard(feature: CloudUnsupportedFeature): NextResponse | null {
  return inCloudProfile() ? cloudUnsupportedResponse(feature) : null;
}
