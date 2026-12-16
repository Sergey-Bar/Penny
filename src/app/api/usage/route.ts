import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import {
  markUsageNoticeSeen,
  resetUsageIdentity,
  setUsageStatsEnabled,
  usageNoticeSeen,
  usageStatsAvailable,
  usageStatsEnabled,
} from "@/server/usage/stats";

export const dynamic = "force-dynamic";

const noStore = { headers: { "Cache-Control": "no-store" } } as const;

const state = () => ({
  enabled: usageStatsEnabled(),
  available: usageStatsAvailable(),
  noticeSeen: usageNoticeSeen(),
});

/** { enabled, available, noticeSeen }: the pseudonymous usage count. */
export const GET = handle("usage", async () => NextResponse.json(state(), noStore));

const ALLOWED = new Set(["enabled", "seen", "resetId"]);

/** { enabled?, seen?, resetId? }: the switch, the notice, or a new random install ID. */
export const PATCH = handle("usage", async (request: Request) => {
  const demoBlocked = demoWorkspaceBlockedResponse(getWorkspaceIdFromRequest(request));
  if (demoBlocked) return demoBlocked;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body))
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const keys = Object.keys(body);
  if (keys.some((key) => !ALLOWED.has(key)))
    return NextResponse.json({ error: "Unknown field" }, { status: 400 });

  const hasEnabled = body.enabled !== undefined;
  const hasSeen = body.seen !== undefined;
  const hasResetId = body.resetId !== undefined;
  if (!hasEnabled && !hasSeen && !hasResetId)
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  if (hasEnabled && typeof body.enabled !== "boolean")
    return NextResponse.json({ error: "enabled must be a boolean" }, { status: 400 });
  if (hasSeen && typeof body.seen !== "boolean")
    return NextResponse.json({ error: "seen must be a boolean" }, { status: 400 });
  if (hasResetId && typeof body.resetId !== "boolean")
    return NextResponse.json({ error: "resetId must be a boolean" }, { status: 400 });

  if (hasEnabled) setUsageStatsEnabled(body.enabled as boolean);
  if (body.seen === true) markUsageNoticeSeen();
  if (body.resetId === true) resetUsageIdentity();

  return NextResponse.json(state(), noStore);
});
