import { NextResponse } from "next/server";
import { RuleError, undoRuleApplication } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

/** Body: { token } — restores the rows a retroactive rule changed, within the one-day window. */
export const POST = defineLegacyRoute("v3/rules/undo", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  try {
    await undoRuleApplication(db, v3WorkspaceId(request), token);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof RuleError)
      return NextResponse.json({ error: error.message, code: error.code }, { status: 409 });
    throw error;
  }
});
