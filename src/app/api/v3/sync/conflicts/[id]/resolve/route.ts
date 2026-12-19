import { NextResponse } from "next/server";
import { syncConflictResolutionSchema } from "@penny/contracts";
import { resolveWorkspaceConflict } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const POST = defineLegacyRoute(
  "v3/sync/conflicts/[id]/resolve",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = v3Database();
    if (!db) {
      return NextResponse.json(
        { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
        { status: 503 },
      );
    }
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = syncConflictResolutionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "resolution must be accept_local or keep_server", code: "bad_request" },
        { status: 400 },
      );
    }
    const outcome = await resolveWorkspaceConflict(
      db,
      v3WorkspaceId(request),
      id,
      parsed.data.resolution,
      "user",
    );
    if (outcome.moved) {
      return NextResponse.json(
        {
          error: "The entity changed again; refresh the conflict before deciding",
          code: "conflict_moved",
          serverVersion: outcome.serverVersion,
        },
        { status: 409 },
      );
    }
    return NextResponse.json(outcome.result);
  },
);
