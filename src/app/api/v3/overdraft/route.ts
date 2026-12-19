import { NextResponse } from "next/server";
import { israelToday } from "@penny/core/dates";
import { getOverdraft } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = defineLegacyRoute("v3/overdraft", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  return NextResponse.json(await getOverdraft(db, v3WorkspaceId(request), israelToday()));
});
