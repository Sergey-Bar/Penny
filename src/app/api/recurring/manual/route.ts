import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { requireV3Database } from "@/server/v3/db";
import { createManualRecurring, ManualRecurringError } from "@/server/insights/manual-recurring";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

export const GET = handle("recurring/manual", async (request: Request) => {
  const pg = requireV3Database();
  return NextResponse.json({
    items: await createManualRecurring(pg, getWorkspaceIdFromRequest(request)).list(),
  });
});

export const POST = handle("recurring/manual", async (request: Request) => {
  const pg = requireV3Database();
  const m = createManualRecurring(pg, getWorkspaceIdFromRequest(request));
  const body = (await request.json().catch(() => null)) ?? {};
  try {
    return NextResponse.json({ id: await m.create(body) });
  } catch (e) {
    if (e instanceof ManualRecurringError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
});
