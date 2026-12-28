import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { bearerToken, verifyApiToken } from "@/server/auth/api-tokens";
import { listTransactions } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v1/transactions", async (request: Request) => {
  const token = bearerToken(request);
  const remote = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const verified = token
    ? await verifyApiToken(token, "read:transactions", { remoteAddress: remote })
    : null;
  if (!verified) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const page = await listTransactions(requireV3Database(), String(verified.workspaceId), {
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    limit: Math.min(200, Number(url.searchParams.get("limit")) || 50),
    offset: Math.max(0, Number(url.searchParams.get("offset")) || 0),
  });
  return NextResponse.json({ transactions: page.transactions, total: page.total });
});
