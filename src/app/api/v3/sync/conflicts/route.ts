import { NextResponse } from "next/server";
import { listWorkspaceConflicts } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v3/sync/conflicts", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const conflicts = await listWorkspaceConflicts(db, v3WorkspaceId(request));
  return NextResponse.json({ conflicts });
});
