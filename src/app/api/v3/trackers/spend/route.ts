import { NextResponse } from "next/server";
import { getTrackerSpend, type TrackerDimension } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const DIMENSIONS = new Set<TrackerDimension>(["category", "tag", "account", "payee"]);

export const GET = handle("v3/trackers/spend", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const url = new URL(request.url);
  const dimension = url.searchParams.get("dimension") as TrackerDimension | null;
  const target = url.searchParams.get("target") ?? "";
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!dimension || !DIMENSIONS.has(dimension))
    return NextResponse.json({ error: "unknown dimension" }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to))
    return NextResponse.json({ error: "from and to are required" }, { status: 400 });
  return NextResponse.json({
    spent: await getTrackerSpend(db, v3WorkspaceId(request), from, to, dimension, target),
  });
});
