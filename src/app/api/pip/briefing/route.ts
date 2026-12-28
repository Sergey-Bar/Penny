import { isAppLocale } from "@/i18n/locales";
import { handle, ApiError, readValidatedJson } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { isPipEnabled } from "@/server/lib/pip-mode";
import { israelToday } from "@/server/lib/date-utils";
import { buildBriefing } from "@/server/pip/briefing";
import { latestBriefing, saveBriefing, setBriefingFeedback } from "@/server/pip/repository";
import type { PipLocale } from "@/lib/pip";

export const dynamic = "force-dynamic";

const feedbackSchema = z.object({
  asOf: z.string().min(1).max(40),
  locale: z.enum(["he", "en", "ru", "fr"]).default("he"),
  feedback: z.enum(["helpful", "not_helpful", "acted", "dismissed"]),
});

function localeOf(request: Request): PipLocale {
  const locale = new URL(request.url).searchParams.get("locale");
  return isAppLocale(locale) ? locale : "he";
}

export const GET = handle("pip/briefing", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  if (!isPipEnabled(workspaceId)) throw new ApiError("Pip is disabled", 409, "pip_disabled");
  const locale = localeOf(request);
  const today = israelToday();
  const existing = await latestBriefing(workspaceId, locale);
  if (existing?.asOf === today) return NextResponse.json(existing);
  const briefing = await buildBriefing({ workspaceId, locale, today });
  await saveBriefing({ workspaceId, asOf: briefing.asOf, locale, briefing });
  return NextResponse.json(briefing);
});

export const POST = handle("pip/briefing", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  if (!isPipEnabled(workspaceId)) throw new ApiError("Pip is disabled", 409, "pip_disabled");
  const locale = localeOf(request);
  const briefing = await buildBriefing({ workspaceId, locale, today: israelToday() });
  await saveBriefing({ workspaceId, asOf: briefing.asOf, locale, briefing });
  return NextResponse.json(briefing);
});

export const PUT = handle("pip/briefing", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  if (!isPipEnabled(workspaceId)) throw new ApiError("Pip is disabled", 409, "pip_disabled");
  const body = await readValidatedJson(request, feedbackSchema);
  await setBriefingFeedback({
    workspaceId,
    asOf: body.asOf,
    locale: body.locale,
    feedback: body.feedback,
  });
  return NextResponse.json({ ok: true });
});
