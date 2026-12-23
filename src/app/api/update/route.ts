import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import {
  latestUpdate,
  setUpdateChannelSetting,
  setUpdateCheckSetting,
  updateChannelSetting,
  updateCheckSetting,
} from "@/server/update/latest";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import { launcherUpdateState } from "@/server/update/launcher";

export const dynamic = "force-dynamic";

/** { update: null } when up to date, else the newer release and how to install it here. */
export const GET = handle("update", async () => {
  return NextResponse.json(
    {
      update: await latestUpdate(),
      enabled: updateCheckSetting(),
      channel: updateChannelSetting(),
      launcher: await launcherUpdateState(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});

/** { enabled, channel }: the update switch and the opt-in stable/beta channel. */
export const PATCH = handle("update", async (request: Request) => {
  const demoBlocked = demoWorkspaceBlockedResponse(getWorkspaceIdFromRequest(request));
  if (demoBlocked) return demoBlocked;
  const body = (await request.json().catch(() => null)) as {
    enabled?: unknown;
    channel?: unknown;
  } | null;
  const hasEnabled = typeof body?.enabled === "boolean";
  const hasChannel = body?.channel === "stable" || body?.channel === "beta";
  if (!hasEnabled && !hasChannel)
    return NextResponse.json(
      { error: "enabled must be a boolean or channel must be stable/beta" },
      { status: 400 },
    );
  if (hasEnabled) setUpdateCheckSetting(body.enabled as boolean);
  if (hasChannel) setUpdateChannelSetting(body.channel as "stable" | "beta");
  return NextResponse.json({
    enabled: updateCheckSetting(),
    channel: updateChannelSetting(),
  });
});
