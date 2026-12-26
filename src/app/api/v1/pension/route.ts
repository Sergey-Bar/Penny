import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { bearerToken, verifyApiToken } from "@/server/auth/api-tokens";
import { withWorkspace } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v1/pension", async (request: Request) => {
  const token = bearerToken(request);
  const remote = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const verified = token
    ? await verifyApiToken(token, "read:pension", { remoteAddress: remote })
    : null;
  if (!verified) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rows = await withWorkspace(requireV3Database(), String(verified.workspaceId), (tx) =>
    tx.all(
      `SELECT id::text AS id, name AS label, provider, manual_value::float8 AS value, currency
           FROM assets WHERE workspace_id = $1 AND type = 'pension' ORDER BY name`,
      [String(verified.workspaceId)],
    ),
  );
  return NextResponse.json({ accounts: rows });
});
