import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getRecap } from "@penny/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { israelToday } from "@/lib/dates";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

// Month keys are household months: `month` picks the period starting in that calendar month, and
// the dates it covers follow the plan's monthStartDay.
export const GET = handle("recap", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const params = new URL(request.url).searchParams;
  const month = params.get("month") ?? undefined;
  const year = params.get("year") ?? undefined;
  if ((month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) || (year && !/^\d{4}$/.test(year))) {
    return NextResponse.json({ error: "invalid month or year" }, { status: 400 });
  }
  const client = requireV3Database();
  return NextResponse.json(
    await getRecap(client, String(workspaceId), { today: israelToday(), month, year }),
  );
});
