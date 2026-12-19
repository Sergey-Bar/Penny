import { NextResponse } from "next/server";
import { CategoryError, setBudgetModesBulk } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

/** Body: { budgetedIds } — every other expense category becomes tracking. */
export const PUT = defineLegacyRoute("v3/categories/budget-modes", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as { budgetedIds?: unknown } | null;
  const ids = body?.budgetedIds;
  if (
    !Array.isArray(ids) ||
    !ids.every((id) => typeof id === "number" && Number.isInteger(id) && id > 0)
  )
    return NextResponse.json(
      { error: "budgetedIds must be an array of positive integers", code: "bad_request" },
      { status: 400 },
    );
  try {
    await setBudgetModesBulk(db, v3WorkspaceId(request), ids);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof CategoryError)
      return NextResponse.json({ error: error.message, code: error.code }, { status: 400 });
    throw error;
  }
});
