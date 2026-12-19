import { NextResponse } from "next/server";
import { revokeWorkspaceDevice } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { requireV3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const DELETE = defineLegacyRoute(
  "v3/devices/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = requireV3Database();
    const { id } = await params;
    const result = await revokeWorkspaceDevice(
      db,
      v3WorkspaceId(request),
      id,
      request.headers.get("x-penny-user"),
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
