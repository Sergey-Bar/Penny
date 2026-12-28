import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { createTaxDividend, listTaxDividends } from "@/server/tax/center";

export const dynamic = "force-dynamic";

export const GET = handle("tax/dividends", async (request: Request) => {
  const dividends = await listTaxDividends(getWorkspaceIdFromRequest(request));
  return NextResponse.json({ dividends });
});

export const POST = handle("tax/dividends", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  const dividend = await createTaxDividend(getWorkspaceIdFromRequest(request), body);
  if (!dividend) return NextResponse.json({ error: "invalid dividend" }, { status: 400 });
  return NextResponse.json(dividend, { status: 201 });
});
