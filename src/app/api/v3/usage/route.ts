import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ApiError } from "@/server/lib/api-error";
import { readV3LocalPrefs, v3UsageState, writeV3LocalPrefs } from "@/server/v3/local-prefs";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const ALLOWED = new Set(["enabled", "seen", "resetId"]);

export const GET = defineRoute({
  route: "v3/usage",
  method: "GET",
  roles: ["admin", "editor", "viewer"],
  handler: async () =>
    NextResponse.json(v3UsageState(), { headers: { "Cache-Control": "no-store" } }),
});

export const PATCH = defineRoute({
  route: "v3/usage",
  method: "PATCH",
  roles: ["admin"],
  idempotent: false,
  requireIdempotencyKey: false,
  handler: async ({ request }) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError("Invalid request", 400, "bad_request");
    }
    const keys = Object.keys(body);
    if (keys.some((key) => !ALLOWED.has(key))) {
      throw new ApiError("Unknown field", 400, "bad_request");
    }
    const hasEnabled = body.enabled !== undefined;
    const hasSeen = body.seen !== undefined;
    const hasResetId = body.resetId !== undefined;
    if (!hasEnabled && !hasSeen && !hasResetId) {
      throw new ApiError("Nothing to update", 400, "bad_request");
    }
    if (hasEnabled && typeof body.enabled !== "boolean") {
      throw new ApiError("enabled must be a boolean", 400, "bad_request");
    }
    if (hasSeen && typeof body.seen !== "boolean") {
      throw new ApiError("seen must be a boolean", 400, "bad_request");
    }
    if (hasResetId && typeof body.resetId !== "boolean") {
      throw new ApiError("resetId must be a boolean", 400, "bad_request");
    }
    const prefs = readV3LocalPrefs();
    if (hasEnabled) prefs.usageEnabled = body.enabled as boolean;
    if (body.seen === true) prefs.usageNoticeSeen = true;
    if (body.resetId === true) prefs.usageInstallId = crypto.randomBytes(16).toString("hex");
    writeV3LocalPrefs({
      usageEnabled: prefs.usageEnabled,
      usageNoticeSeen: prefs.usageNoticeSeen,
      usageInstallId: prefs.usageInstallId,
    });
    return NextResponse.json(v3UsageState(), { headers: { "Cache-Control": "no-store" } });
  },
});
