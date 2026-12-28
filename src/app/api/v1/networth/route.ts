import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { bearerToken, verifyApiToken } from "@/server/auth/api-tokens";
import { getReportNetWorthHistory } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v1/networth", async (request: Request) => {
  const token = bearerToken(request);
  const remote = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const verified = token
    ? await verifyApiToken(token, "read:networth", { remoteAddress: remote })
    : null;
  if (!verified) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const history = await getReportNetWorthHistory(
    requireV3Database(),
    String(verified.workspaceId),
    "0000-01-01",
    "9999-12-31",
  );
  return NextResponse.json({ history });
});
