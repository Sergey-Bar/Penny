import { getMerchantRows } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";

/** Every merchant with how often and how much, for Settings > Payees. */
export const GET = handle("transactions/merchants", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  return NextResponse.json({ merchants: await getMerchantRows(client, workspaceId) });
});
