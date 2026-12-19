import { NextResponse } from "next/server";
import { israelToday } from "@penny/core/dates";
import { getNetWorthReport } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = defineLegacyRoute("v3/reports/net-worth-drivers", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const months = Math.min(
    Math.max(Math.trunc(Number(new URL(request.url).searchParams.get("months") ?? "12")) || 12, 1),
    36,
  );
  return NextResponse.json(
    await getNetWorthReport(db, v3WorkspaceId(request), israelToday(), months),
  );
});
