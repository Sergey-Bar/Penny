import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { israelToday } from "@/server/lib/date-utils";
import { addDaysISO } from "@/lib/insight-lifecycle";
import { RECURRING_REVIEW_DAYS, recurringReviewKey } from "@/lib/recurring-review";
import { setInsightState } from "@/server/db/queries/insight-state";

export const dynamic = "force-dynamic";

/** "Keep" schedules the next review; "ignore" removes a false recurring series. No cancellation. */
export const POST = handle("insights/recurring/review", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as {
    merchant?: unknown;
    action?: unknown;
  } | null;
  const merchant = typeof body?.merchant === "string" ? body.merchant.trim() : "";
  const action = body?.action;
  if (!merchant || merchant.length > 120 || (action !== "keep" && action !== "ignore")) {
    return NextResponse.json({ error: "merchant and action are required" }, { status: 400 });
  }
  if (action === "keep") {
    await setInsightState(
      workspaceId,
      recurringReviewKey(merchant),
      "snoozed",
      addDaysISO(israelToday(), RECURRING_REVIEW_DAYS),
    );
  } else {
    await setInsightState(workspaceId, recurringReviewKey(merchant), "dismissed");
  }
  return NextResponse.json({ ok: true });
});
