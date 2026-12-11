import "server-only";

import { NextResponse } from "next/server";
import { handle, ApiError } from "@/server/lib/api-error";
import { requireOpsAdmin } from "@/server/lib/ops-auth";
import { getDb } from "@/server/db";
import { rotateDatabaseKey } from "@/server/db/rotate-key";
import { currentRequestId } from "@/server/lib/request-context";

export const POST = handle("ops/rotate-key", async (request: Request) => {
  requireOpsAdmin(request);
  const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
  if (body?.confirm !== "rotate")
    throw new ApiError("confirm 'rotate' is required", 400, "confirm_required");

  const result = rotateDatabaseKey();
  const workspace = getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as
    { id: number } | undefined;
  getDb()
    .prepare(
      `INSERT INTO audit_log
         (workspace_id, actor, action, entity_type, entity_id, request_id, before_json)
       VALUES (?, 'admin', 'db.key.rotate', 'database', 'db-key', ?, ?)`,
    )
    .run(
      workspace?.id ?? null,
      currentRequestId() ?? null,
      JSON.stringify({
        rekeyedBackups: result.rekeyedBackups,
        keptOldKeyBackups: result.keptOldKeyBackups,
        rotatedAt: result.rotatedAt,
      }),
    );
  return NextResponse.json({ success: true, ...result });
});
