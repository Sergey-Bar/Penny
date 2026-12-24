import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import {
  linkPlanned,
  matchPlanned,
  rejectCandidate,
  unlinkPlanned,
} from "@/server/db/queries/planned";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { israelToday } from "@/server/lib/date-utils";
import { safePositiveInt } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

/**
 * Body: { action, itemId?, txnId? }.
 * "match" runs the automatic matching, "link" takes a candidate the user picked,
 * "reject" hides one candidate, "unlink" undoes a match.
 */
export const POST = handle("planned/act", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    itemId?: unknown;
    txnId?: unknown;
  } | null;
  const action = body?.action;
  const itemId = body?.itemId == null ? null : safePositiveInt(body.itemId);
  const txnId = body?.txnId == null ? null : safePositiveInt(body.txnId);

  if (action === "match") return NextResponse.json(matchPlanned(workspaceId, israelToday()));
  if (action !== "link" && action !== "reject" && action !== "unlink") return bad("unknown action");
  if (itemId == null) return bad("invalid item");

  if (action === "unlink") {
    return unlinkPlanned(workspaceId, itemId)
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (txnId == null) return bad("invalid transaction");
  const done =
    action === "link"
      ? linkPlanned(workspaceId, itemId, txnId)
      : rejectCandidate(workspaceId, itemId, txnId);
  return done
    ? NextResponse.json({ success: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
