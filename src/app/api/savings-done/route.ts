import { handle } from "@/server/lib/api-error";
import { finiteNumber } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { withWorkspace } from "@penny/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import type { DoneSaving } from "@/lib/money-on-table";

export const dynamic = "force-dynamic";

export const GET = handle("savings-done", async (request: Request) => {
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const client = requireV3Database();
  const done = await withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ key: string; yearly: string | number }>(
      "SELECT key, yearly FROM savings_done WHERE workspace_id = $1 ORDER BY done_at",
      [workspaceId],
    );
    return rows.map((row) => ({ key: row.key, yearly: Number(row.yearly) })) as DoneSaving[];
  });
  return NextResponse.json({ done });
});

/** Body: { key, yearly, done: boolean }. Marks a "money on the table" item done (keeping its yearly saving) or undoes it. */
export const POST = handle("savings-done", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const key = typeof body?.key === "string" ? body.key.slice(0, 300) : "";
  const yearly = body?.yearly == null ? 0 : finiteNumber(body.yearly);
  if (!key || yearly == null || yearly < 0 || yearly > 10_000_000)
    return NextResponse.json(
      { error: "a key and a yearly amount of 0 or more are required" },
      { status: 400 },
    );
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const client = requireV3Database();
  await withWorkspace(client, workspaceId, async (tx) => {
    if (body?.done === false) {
      await tx.query("DELETE FROM savings_done WHERE workspace_id = $1 AND key = $2", [
        workspaceId,
        key,
      ]);
    } else {
      await tx.query(
        `INSERT INTO savings_done (workspace_id, key, yearly) VALUES ($1, $2, $3)
         ON CONFLICT (workspace_id, key) DO UPDATE SET yearly = EXCLUDED.yearly`,
        [workspaceId, key, yearly],
      );
    }
  });
  return NextResponse.json({ success: true });
});
