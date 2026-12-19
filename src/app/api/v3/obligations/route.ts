import { NextResponse } from "next/server";
import { getObligationsSummary } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = defineLegacyRoute("v3/obligations", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  return NextResponse.json(await getObligationsSummary(db, v3WorkspaceId(request)));
});
