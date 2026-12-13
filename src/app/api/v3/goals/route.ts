import { NextResponse } from "next/server";
import { createGoal } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const POST = handle("v3/goals", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    name?: unknown;
    targetAmount?: unknown;
    targetDate?: unknown;
  } | null;
  if (typeof body?.name !== "string" || typeof body.targetAmount !== "string") {
    return NextResponse.json(
      { error: "name and targetAmount are required", code: "bad_request" },
      { status: 400 },
    );
  }
  return NextResponse.json(
    await createGoal(db, v3WorkspaceId(request), {
      name: body.name,
      targetAmount: body.targetAmount,
      targetDate: typeof body.targetDate === "string" ? body.targetDate : null,
    }),
    { status: 201 },
  );
});
