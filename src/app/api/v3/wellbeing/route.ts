import { NextResponse } from "next/server";
import { israelToday } from "@penny/core/dates";
import { getWellbeingHistory, recordWellbeing } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

export const GET = defineLegacyRoute("v3/wellbeing", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  return NextResponse.json(await getWellbeingHistory(db, v3WorkspaceId(request)));
});

/** Body: { answers: number[5] } — five answers 0-4, replacing today's entry. */
export const POST = defineLegacyRoute("v3/wellbeing", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const body = (await request.json().catch(() => null)) as { answers?: unknown } | null;
  const answers = body?.answers;
  const history = Array.isArray(answers)
    ? await recordWellbeing(db, v3WorkspaceId(request), answers, israelToday())
    : null;
  if (!history)
    return NextResponse.json(
      { error: "five answers 0-4 are required", code: "bad_request" },
      { status: 400 },
    );
  return NextResponse.json(history);
});
