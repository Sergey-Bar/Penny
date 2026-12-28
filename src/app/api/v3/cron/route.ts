import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { dispatchOutbox } from "@penny/db";
import { ProfileConfigError, cloudConfigIssues, resolveProfileName } from "@/lib/runtime-profile";
import { requireV3Database } from "@/server/v3/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Protected bounded cron tick for the cloud profile. Vercel Cron calls it with
 * `Authorization: Bearer <PENNY_CRON_SECRET>` (or x-cron-secret); desktop/server run the worker.
 */
export const GET = defineRoute({
  route: "v3/cron",
  method: "GET",
  workspace: "none",
  requiresDatabase: false,
  handler: async ({ request }) => {
    let profile: "desktop" | "server" | "cloud";
    try {
      profile = resolveProfileName(process.env);
    } catch (error) {
      return NextResponse.json(
        {
          error: "invalid_profile",
          code: error instanceof ProfileConfigError ? error.code : "invalid_profile",
        },
        { status: 503 },
      );
    }
    if (profile !== "cloud") {
      return NextResponse.json(
        {
          error: "cron is only used by the cloud profile; desktop/server run the worker",
          code: "cron_not_supported",
        },
        { status: 409 },
      );
    }
    const issues = cloudConfigIssues(process.env);
    if (issues.length) {
      return NextResponse.json(
        { error: "cloud_not_configured", code: issues[0].code },
        { status: 503 },
      );
    }
    const secret = process.env.PENNY_CRON_SECRET ?? "";
    const auth = request.headers.get("authorization") ?? "";
    const presented = auth.toLowerCase().startsWith("bearer ")
      ? auth.slice(7).trim()
      : (request.headers.get("x-cron-secret") ?? "").trim();
    if (!secret || !presented || !safeEqual(presented, secret)) {
      return NextResponse.json(
        { error: "unauthorized", code: "cron_unauthorized" },
        { status: 401 },
      );
    }
    const db = requireV3Database();
    const outbox = await dispatchOutbox(db, async () => undefined, {
      limit: 25,
      owner: "cloud-cron",
    });
    return NextResponse.json({ ok: true, outbox });
  },
});
