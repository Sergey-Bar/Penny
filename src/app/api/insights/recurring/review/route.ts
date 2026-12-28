import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { israelToday } from "@/server/lib/date-utils";
import { addDaysISO } from "@/lib/insight-lifecycle";
import { RECURRING_REVIEW_DAYS, seriesReviewKey } from "@/lib/recurring-review";
import { setInsightState } from "@/server/db/queries/insight-state";
import { getDb } from "@/server/db";
import { viewerHiddenRows } from "@/server/lib/account-privacy";
import { loadRecurringSeries } from "@/server/insights/data";

export const dynamic = "force-dynamic";

/** Review a visible series only. No transactions or contracts are changed. */
export const POST = handle("insights/recurring/review", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as {
    merchant?: unknown;
    action?: unknown;
    reviewId?: unknown;
  } | null;
  const merchant = typeof body?.merchant === "string" ? body.merchant.trim() : "";
  const action = body?.action;
  if (
    !merchant ||
    (body?.reviewId === undefined && (merchant.length > 120 || action === "restore")) ||
    (body?.reviewId !== undefined && !Number.isSafeInteger(body.reviewId)) ||
    (action !== "keep" && action !== "ignore" && action !== "restore")
  ) {
    return NextResponse.json({ error: "merchant and action are required" }, { status: 400 });
  }
  return getDb()
    .transaction(() => {
      const workspaceId = getWorkspaceIdFromRequest(request);
      const today = israelToday();
      const { series, ignoredSeries } = loadRecurringSeries(
        workspaceId,
        today,
        viewerHiddenRows(request, workspaceId),
      );
      // Older clients send just the merchant. Never apply an ambiguous decision.
      const matches = [...series, ...ignoredSeries].filter(
        (s) =>
          s.merchant.trim() === merchant &&
          (body?.reviewId === undefined || s.reviewId === body.reviewId),
      );
      const id = matches.length === 1 ? matches[0].reviewId : undefined;
      if (
        !id ||
        (id < 0 && action === "ignore") ||
        ignoredSeries.includes(matches[0]) !== (action === "restore")
      ) {
        return NextResponse.json({ error: "Recurring payment not found" }, { status: 404 });
      }
      setInsightState(
        workspaceId,
        seriesReviewKey(id),
        action === "ignore" ? "dismissed" : action === "restore" ? "seen" : "snoozed",
        action === "keep" ? addDaysISO(today, RECURRING_REVIEW_DAYS) : null,
      );
      return NextResponse.json({ ok: true });
    })
    .immediate();
});
