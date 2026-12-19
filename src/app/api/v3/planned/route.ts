import { NextResponse } from "next/server";
import { israelToday } from "@penny/core/dates";
import { getPlannedPayload, PlannedError, savePlannedItem } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { parsePlannedInput } from "@/server/lib/planned-input";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

const failure = (error: PlannedError) =>
  NextResponse.json(
    { error: error.code, code: error.code },
    { status: error.code === "not-found" ? 404 : 400 },
  );

export const GET = defineLegacyRoute("v3/planned", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const billingDay =
    Number(new URL(request.url).searchParams.get("billingDay") ?? process.env.CARD_BILLING_DAY) ||
    10;
  return NextResponse.json(
    await getPlannedPayload(db, v3WorkspaceId(request), {
      today: israelToday(),
      billingDay,
    }),
  );
});

/** Body: { item }. Creates a planned expense, or updates it when item.id is set. */
export const POST = defineLegacyRoute("v3/planned", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const body = (await request.json().catch(() => null)) as { item?: unknown } | null;
  const parsed = parsePlannedInput(body?.item);
  if (typeof parsed === "string")
    return NextResponse.json({ error: parsed, code: "bad_request" }, { status: 400 });
  try {
    const id = await savePlannedItem(db, v3WorkspaceId(request), parsed);
    return NextResponse.json({ success: true, id });
  } catch (error) {
    if (error instanceof PlannedError) return failure(error);
    throw error;
  }
});
