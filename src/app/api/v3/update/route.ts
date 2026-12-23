import { NextResponse } from "next/server";
import pkg from "../../../../../package.json";
import { compareSemver } from "@/lib/version";
import { ApiError } from "@/server/lib/api-error";
import { checkForUpdate, HOW_TO_UPDATE, installKind, type UpdateInfo } from "@/server/update/check";
import { readV3LocalPrefs, writeV3LocalPrefs } from "@/server/v3/local-prefs";
import { defineRoute } from "@/server/v3/http/define-route";
import { launcherUpdateState } from "@/server/update/launcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SIX_HOURS = 6 * 60 * 60 * 1000;
let cache: {
  at: number;
  current: string;
  channel: "stable" | "beta";
  info: UpdateInfo | null;
} | null = null;

function updateState() {
  const prefs = readV3LocalPrefs();
  return {
    enabled: prefs.updateEnabled && process.env.PENNY_UPDATE_CHECK !== "0",
    channel: prefs.updateChannel,
  };
}

async function latestV3Update() {
  const prefs = readV3LocalPrefs();
  if (
    !prefs.updateEnabled ||
    process.env.PENNY_UPDATE_CHECK === "0" ||
    process.env.PENNY_DEMO === "1"
  ) {
    return null;
  }
  const current = pkg.version;
  const channel = prefs.updateChannel;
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
        repo: process.env.PENNY_UPDATE_REPO || "Sergey-Bar/Penny",
        current,
        includePrerelease: channel === "beta",
      }).catch(() => null),
    };
  }
  const info = cache.info;
  if (!info || info.latest === current || compareSemver(info.latest, current) <= 0) return null;
  const install = installKind(process.env.PENNY_INSTALL);
  return {
    current,
    latest: info.latest,
    url: info.url,
    install,
    howTo: HOW_TO_UPDATE[install],
    channel,
  };
}

export const GET = defineRoute({
  route: "v3/update",
  method: "GET",
  roles: ["admin", "editor", "viewer"],
  handler: async () =>
    NextResponse.json(
      { update: await latestV3Update(), ...updateState(), launcher: await launcherUpdateState() },
      { headers: { "Cache-Control": "no-store" } },
    ),
});

export const PATCH = defineRoute({
  route: "v3/update",
  method: "PATCH",
  roles: ["admin"],
  idempotent: false,
  requireIdempotencyKey: false,
  handler: async ({ request }) => {
    const body = (await request.json().catch(() => null)) as {
      enabled?: unknown;
      channel?: unknown;
    } | null;
    const hasEnabled = typeof body?.enabled === "boolean";
    const hasChannel = body?.channel === "stable" || body?.channel === "beta";
    if (!hasEnabled && !hasChannel) {
      throw new ApiError(
        "enabled must be a boolean or channel must be stable/beta",
        400,
        "bad_request",
      );
    }
    if (hasEnabled) writeV3LocalPrefs({ updateEnabled: body.enabled as boolean });
    if (hasChannel) {
      writeV3LocalPrefs({ updateChannel: body.channel as "stable" | "beta" });
      cache = null;
    }
    return NextResponse.json(updateState());
  },
});
