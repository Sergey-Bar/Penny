import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { bearerToken, verifyApiToken } from "@/server/auth/api-tokens";
import { buildReportPack } from "@/server/finance/report-pack";
import { israelToday } from "@/lib/dates";

export const dynamic = "force-dynamic";

export const GET = handle("v1/reports/pack", async (request: Request) => {
  const token = bearerToken(request);
  const remote = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const verified = token
    ? await verifyApiToken(token, "read:reports", { remoteAddress: remote })
    : null;
  if (!verified) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const today = israelToday();
  const year = Number(today.slice(0, 4));
  return NextResponse.json(
    await buildReportPack(verified.workspaceId, {
      from: url.searchParams.get("from") ?? `${year}-01-01`,
      to: url.searchParams.get("to") ?? today,
      sections: url.searchParams.get("sections")?.split(",").filter(Boolean),
    }),
  );
});
