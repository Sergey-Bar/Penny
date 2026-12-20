import { NextResponse } from "next/server";
import { previewRule, RuleError } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { parseRuleBody } from "@/server/rules/parse";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

/** Body: { rule } — how many existing transactions the rule would change, plus up to five names. */
export const POST = defineLegacyRoute("v3/rules/preview", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    rule?: Record<string, unknown>;
  } | null;
  const rule = parseRuleBody(body?.rule ?? null);
  if (!rule)
    return NextResponse.json({ error: "Invalid rule", code: "bad_request" }, { status: 400 });
  try {
    return NextResponse.json(await previewRule(db, v3WorkspaceId(request), rule));
  } catch (error) {
    if (error instanceof RuleError)
      return NextResponse.json({ error: error.message, code: error.code }, { status: 400 });
    throw error;
  }
});
