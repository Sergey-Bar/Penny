import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { withWorkspace } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

const CONFIRM_DELETE_ALL = "delete-all-transactions";

export const DELETE = handle("data/transactions", async (request: Request) => {
  // Destructive and unrecoverable: refuse unless the caller explicitly confirms (the settings dialog does).
  const confirm = ((await request.json().catch(() => null)) as { confirm?: unknown } | null)
    ?.confirm;
  if (confirm !== CONFIRM_DELETE_ALL)
    return NextResponse.json({ error: "confirm" }, { status: 400 });
  const workspaceId = getWorkspaceIdFromRequest(request);
  const deleted = await withWorkspace(requireV3Database(), String(workspaceId), async (tx) => {
    const counts = await tx.get<{ tx: string; sync: string; memory: string }>(
      `SELECT (SELECT COUNT(*) FROM transactions WHERE workspace_id = $1)::text AS tx,
              (SELECT COUNT(*) FROM sync_runs WHERE workspace_id = $1)::text AS sync,
              (SELECT COUNT(*) FROM merchant_categories WHERE workspace_id = $1)::text AS memory`,
      [String(workspaceId)],
    );
    await tx.query("DELETE FROM transactions WHERE workspace_id = $1", [String(workspaceId)]);
    await tx.query("DELETE FROM sync_runs WHERE workspace_id = $1", [String(workspaceId)]);
    await tx.query("DELETE FROM merchant_categories WHERE workspace_id = $1", [
      String(workspaceId),
    ]);
    return {
      txCount: Number(counts?.tx ?? 0),
      syncCount: Number(counts?.sync ?? 0),
      memoryCount: Number(counts?.memory ?? 0),
    };
  });

  return NextResponse.json({
    success: true,
    deleted,
  });
});
