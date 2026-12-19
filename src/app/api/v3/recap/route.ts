import { NextResponse } from "next/server";
import { israelToday } from "@penny/core/dates";
import { getRecap } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = defineLegacyRoute("v3/recap", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const params = new URL(request.url).searchParams;
  const month = params.get("month") ?? undefined;
  const year = params.get("year") ?? undefined;
  if ((month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) || (year && !/^\d{4}$/.test(year))) {
    return NextResponse.json({ error: "invalid month or year" }, { status: 400 });
  }
  return NextResponse.json(
    await getRecap(db, v3WorkspaceId(request), { today: israelToday(), month, year }),
  );
});
