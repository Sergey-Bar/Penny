import { NextResponse } from "next/server";
import { israelToday, monthKey } from "@penny/core/dates";
import { createBudget } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const POST = defineLegacyRoute("v3/plan/budget", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    categoryId?: unknown;
    monthlyAmount?: unknown;
    period?: unknown;
  } | null;
  const categoryId = Number(body?.categoryId);
  if (
    !Number.isSafeInteger(categoryId) ||
    categoryId <= 0 ||
    typeof body?.monthlyAmount !== "string"
  ) {
    return NextResponse.json(
      { error: "categoryId and monthlyAmount are required", code: "bad_request" },
      { status: 400 },
    );
  }
  const result = await createBudget(db, v3WorkspaceId(request), {
    categoryId,
    monthlyAmount: body.monthlyAmount,
    period: typeof body.period === "string" ? body.period : monthKey(israelToday()),
  });
  return NextResponse.json(result, { status: 201 });
});
