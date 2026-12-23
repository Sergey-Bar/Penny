import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { bearerToken, verifyApiToken } from "@/server/auth/api-tokens";
import { netWorthHistory } from "@/server/db/queries/assets";

export const dynamic = "force-dynamic";

export const GET = handle("v1/networth", async (request: Request) => {
  const token = bearerToken(request);
  const remote = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const verified = token ? verifyApiToken(token, "read:networth", { remoteAddress: remote }) : null;
  if (!verified) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ history: netWorthHistory(verified.workspaceId) });
});
