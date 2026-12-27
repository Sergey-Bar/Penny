import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { listTaxSales, sellTaxLots } from "@/server/tax/center";

export const dynamic = "force-dynamic";

export const GET = handle("tax/sales", async (request: Request) => {
  const sales = await listTaxSales(getWorkspaceIdFromRequest(request));
  return NextResponse.json({ sales });
});

export const POST = handle("tax/sales", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  const result = await sellTaxLots(getWorkspaceIdFromRequest(request), body);
  if (!result) return NextResponse.json({ error: "invalid sale" }, { status: 400 });
  return NextResponse.json(result, { status: 201 });
});
