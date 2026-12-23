import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { bearerToken, verifyApiToken } from "@/server/auth/api-tokens";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

export const GET = handle("v1/pension", async (request: Request) => {
  const token = bearerToken(request);
  const remote = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const verified = token ? verifyApiToken(token, "read:pension", { remoteAddress: remote }) : null;
  if (!verified) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rows = getDb()
    .prepare(
      `SELECT id, label, provider, manual_value AS value, currency FROM assets
        WHERE workspace_id = ? AND type = 'pension' ORDER BY label`,
    )
    .all(verified.workspaceId);
  return NextResponse.json({ accounts: rows });
});
