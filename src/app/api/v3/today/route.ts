import { NextResponse } from "next/server";
import { israelToday, monthKey } from "@penny/core/dates";
import { getTodaySummary } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = defineLegacyRoute("v3/today", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const url = new URL(request.url);
  const today = israelToday();
  const from = url.searchParams.get("from") ?? `${monthKey(today)}-01`;
  const to = url.searchParams.get("to") ?? today;
  try {
    const summary = await getTodaySummary(db, v3WorkspaceId(request), { from, to });
    return NextResponse.json(summary);
  } catch (error) {
    throw error;
  }
});
