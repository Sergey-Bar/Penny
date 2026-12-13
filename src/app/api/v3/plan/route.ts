import { NextResponse } from "next/server";
import { israelToday, monthKey } from "@penny/core/dates";
import { getPlanSummary } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v3/plan", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const url = new URL(request.url);
  const period = url.searchParams.get("period") ?? monthKey(israelToday());
  return NextResponse.json(await getPlanSummary(db, v3WorkspaceId(request), period));
});
