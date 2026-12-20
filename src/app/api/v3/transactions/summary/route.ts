import { NextResponse } from "next/server";
import { getTransactionsSummary } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = defineLegacyRoute("v3/transactions/summary", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  if (!from || !to)
    return NextResponse.json({ error: "from and to are required" }, { status: 400 });
  if (!ISO.test(from) || !ISO.test(to))
    return NextResponse.json({ error: "from and to must be YYYY-MM-DD" }, { status: 400 });
  const credentialIds = searchParams
    .getAll("credentialIds")
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);
  return NextResponse.json(
    await getTransactionsSummary(db, v3WorkspaceId(request), from, to, {
      credentialIds: credentialIds.length > 0 ? credentialIds : undefined,
    }),
  );
});
