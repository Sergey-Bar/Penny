import { NextResponse } from "next/server";
import { getPivot } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

/** Spending by category for the last ?months= months (3 to 24, default 6). */
export const GET = defineLegacyRoute("v3/pivot", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const asked = Number(new URL(request.url).searchParams.get("months") ?? 6);
  const months = Number.isInteger(asked) ? Math.min(24, Math.max(3, asked)) : 6;
  return NextResponse.json(await getPivot(db, v3WorkspaceId(request), months));
});
