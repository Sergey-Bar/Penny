import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { deleteTrade } from "@/server/db/queries/holding-trades";
import { safePositiveInt } from "@/server/lib/api-input";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

export const dynamic = "force-dynamic";

export const DELETE = handle(
  "assets/trades/[tradeId]",
  async (request: Request, { params }: { params: Promise<{ tradeId: string }> }) => {
    const id = safePositiveInt((await params).tradeId);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    return deleteTrade(getWorkspaceIdFromRequest(request), id)
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);
