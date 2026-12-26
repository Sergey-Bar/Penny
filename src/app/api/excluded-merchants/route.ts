import { listExcludedMerchants } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("excluded-merchants", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  return NextResponse.json({ rules: await listExcludedMerchants(client, workspaceId) });
});
