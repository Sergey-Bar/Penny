import { NextResponse } from "next/server";
import { revokeWorkspaceDevice } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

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
    const result = await revokeWorkspaceDevice(
      db,
      v3WorkspaceId(request),
      id,
      request.headers.get("x-penny-user") ?? "user",
    );
    if (result === "invalid") {
      return NextResponse.json(
        { error: "invalid device id", code: "bad_request" },
        { status: 400 },
      );
    }
    if (result === "not_found") {
      return NextResponse.json({ error: "Unknown device", code: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  },
);
