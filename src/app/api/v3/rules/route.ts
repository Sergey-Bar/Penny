import { NextResponse } from "next/server";
import { applyRuleToPastWithUndo, createRule, listRules, RuleError } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { parseRuleBody } from "@/server/rules/parse";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

const failure = (error: RuleError) =>
  NextResponse.json(
    { error: error.message, code: error.code },
    { status: error.code === "undo-expired" ? 409 : 400 },
  );

export const GET = defineLegacyRoute("v3/rules", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  return NextResponse.json(await listRules(db, v3WorkspaceId(request)));
});

/** Body: the rule shape plus applyToPast. Returns the rule id and, when applied, the undo token. */
export const POST = defineLegacyRoute("v3/rules", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const rule = parseRuleBody(body);
  if (!rule || (body?.applyToPast != null && typeof body.applyToPast !== "boolean")) {
    return NextResponse.json({ error: "Invalid rule", code: "bad_request" }, { status: 400 });
  }
  const workspaceId = v3WorkspaceId(request);
  try {
    const id = await createRule(db, workspaceId, rule);
    const applied =
      body?.applyToPast === true
        ? await applyRuleToPastWithUndo(db, workspaceId, rule)
        : { applied: 0, undoToken: null };
    return NextResponse.json(
      {
        id,
        applied: applied.applied,
        undoToken: applied.undoToken,
        undoExpiresInHours: applied.undoToken ? 24 : 0,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof RuleError) return failure(error);
    throw error;
  }
});
