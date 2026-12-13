import { NextResponse } from "next/server";
import { listCategories } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v3/categories", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  try {
    return NextResponse.json(await listCategories(db, v3WorkspaceId(request)));
  } catch (error) {
    throw error;
  }
});
