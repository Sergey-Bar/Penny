import { NextResponse } from "next/server";
import { createAsset } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const POST = handle("v3/assets", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    name?: unknown;
    value?: unknown;
    isLiability?: unknown;
    type?: unknown;
  } | null;
  if (typeof body?.name !== "string" || typeof body.value !== "string") {
    return NextResponse.json(
      { error: "name and value are required", code: "bad_request" },
      { status: 400 },
    );
  }
  return NextResponse.json(
    await createAsset(db, v3WorkspaceId(request), {
      name: body.name,
      value: body.value,
      isLiability: body.isLiability === true,
      type: typeof body.type === "string" ? body.type : undefined,
    }),
    { status: 201 },
  );
});
