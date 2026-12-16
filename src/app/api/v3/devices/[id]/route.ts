import { NextResponse } from "next/server";
import { revokeDevice, withWorkspace } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

export const DELETE = handle(
  "v3/devices/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = v3Database();
    if (!db) {
      return NextResponse.json(
        { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
        { status: 503 },
      );
    }
    const { id } = await params;
    if (!UUID.test(id)) {
      return NextResponse.json(
        { error: "invalid device id", code: "bad_request" },
        { status: 400 },
      );
    }
    const workspaceId = v3WorkspaceId(request);
    await withWorkspace(db, workspaceId, async (tx) => {
      await revokeDevice(tx, id);
      await tx.query(
        `INSERT INTO audit_log
           (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
         VALUES ($1, 'user', 'device.revoke', 'devices', $2, '{}'::jsonb, '{}'::jsonb)`,
        [workspaceId, id],
      );
    });
    return NextResponse.json({ success: true });
  },
);
