import { NextResponse } from "next/server";
import { israelToday } from "@penny/core/dates";
import {
  linkPlannedItem,
  matchPlanned,
  PlannedError,
  rejectPlannedCandidate,
  unlinkPlannedItem,
} from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const ITEM_ACTIONS = new Set(["link", "reject", "unlink"]);

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

const bad = (error: string) => NextResponse.json({ error, code: "bad_request" }, { status: 400 });

/**
 * Body: { action, itemId?, txnId? }.
 * "match" runs automatic matching, "link" takes a candidate the user picked, "reject" hides one
 * candidate, "unlink" undoes a match.
 */
export const POST = defineLegacyRoute("v3/planned/act", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    itemId?: unknown;
    txnId?: unknown;
  } | null;
  const workspaceId = v3WorkspaceId(request);
  const action = body?.action;
  const itemId = body?.itemId == null ? null : Number(body.itemId);
  const txnId = body?.txnId == null ? null : Number(body.txnId);

  try {
    if (action === "match")
      return NextResponse.json(await matchPlanned(db, workspaceId, { today: israelToday() }));
    if (!ITEM_ACTIONS.has(String(action))) return bad("unknown action");
    if (itemId == null || !Number.isInteger(itemId)) return bad("invalid item");
    if (action === "unlink") {
      const done = await unlinkPlannedItem(db, workspaceId, itemId);
      return done
        ? NextResponse.json({ success: true })
        : NextResponse.json({ error: "not found", code: "not-found" }, { status: 404 });
    }
    if (txnId == null || !Number.isInteger(txnId)) return bad("invalid transaction");
    const done =
      action === "link"
        ? await linkPlannedItem(db, workspaceId, itemId, txnId)
        : await rejectPlannedCandidate(db, workspaceId, itemId, txnId);
    return done
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found", code: "not-found" }, { status: 404 });
  } catch (error) {
    if (error instanceof PlannedError)
      return NextResponse.json(
        { error: error.code, code: error.code },
        { status: error.code === "not-found" ? 404 : 400 },
      );
    throw error;
  }
});
