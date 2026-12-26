import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { createTaxLot, listTaxLots } from "@/server/tax/center";

export const dynamic = "force-dynamic";

export const GET = handle("tax/lots", async (request: Request) => {
  const lots = await listTaxLots(getWorkspaceIdFromRequest(request));
  return NextResponse.json({ lots });
});

export const POST = handle("tax/lots", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  const lot = await createTaxLot(getWorkspaceIdFromRequest(request), body);
  if (!lot) return NextResponse.json({ error: "invalid lot" }, { status: 400 });
  return NextResponse.json(lot, { status: 201 });
});
