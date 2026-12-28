import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { dismissSuggestionKey, setInsightStateRow } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { viewerExcludedAccounts } from "@/server/lib/account-privacy";
import { israelToday } from "@/server/lib/date-utils";
import { addDaysISO } from "@/lib/insight-lifecycle";
import { recordDecision } from "@/server/coach/decisions";
import { buildSuggestionFeed } from "@/server/insights/suggestion-feed";
import { finiteNumber } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

export const GET = handle("suggestions", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  const hidden = (await viewerExcludedAccounts(request, ws)).hidden;
  return NextResponse.json(
    await buildSuggestionFeed(ws, israelToday(), { excludeAccounts: hidden }),
  );
});

const ACTIONS = ["seen", "planned", "done", "dismissed", "snoozed"] as const;
type Action = (typeof ACTIONS)[number];

/** Body: { key, action?, days? } — default keeps the old dismiss behavior. */
export const POST = handle("suggestions", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  const db = requireV3Database();
  const body = await request.json().catch(() => null);
  const key = typeof body?.key === "string" ? body.key.slice(0, 300) : "";
  if (!key) return NextResponse.json({ error: "key is required" }, { status: 400 });
  // Recurring decisions require a currently visible series in the review endpoint.
  if (key.startsWith("recurring:") || key.startsWith("recurring-id:"))
    return NextResponse.json({ error: "Invalid suggestion key" }, { status: 400 });
  const action: Action = ACTIONS.includes(body?.action) ? body.action : "dismissed";
  if (action === "dismissed" || action === "done") {
    await dismissSuggestionKey(db, String(ws), key);
  }
  if (action === "snoozed") {
    const days = Math.min(90, Math.max(1, Math.trunc(finiteNumber(body?.days) ?? 7) || 7));
    await setInsightStateRow(db, String(ws), key, "snoozed", addDaysISO(israelToday(), days));
  } else {
    await setInsightStateRow(db, String(ws), key, action);
  }
  const impact = finiteNumber(body?.expectedImpact);
  await recordDecision(ws, {
    insightKey: key,
    action,
    expectedImpact: impact,
    note: typeof body?.note === "string" ? body.note.slice(0, 500) : null,
  });
  return NextResponse.json({ success: true, status: action });
});
