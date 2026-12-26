import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getOverdraft } from "@penny/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { israelToday } from "@/lib/dates";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

/** Overdraft interest paid in the last 12 months, and today's bank balance. */
export const GET = handle("overdraft", async (request: Request) => {
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const client = requireV3Database();
  return NextResponse.json(await getOverdraft(client, workspaceId, israelToday()));
});
