import { NextResponse } from "next/server";
import { deletePlannedItem, PlannedError, setPlannedStatus, type PlannedFailure } from "@penny/db";
import { PLANNED_STATUSES, type PlannedStatus } from "@penny/core/planned";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

const failure = (error: PlannedError | PlannedFailure) => {
  const code = error instanceof PlannedError ? error.code : error;
  return NextResponse.json({ error: code, code }, { status: code === "not-found" ? 404 : 400 });
};

const bad = (error: string) => NextResponse.json({ error, code: "bad_request" }, { status: 400 });

/** Body: { status } — cancel, restore or mark matched; full edits go through POST /api/v3/planned. */
export const PATCH = defineLegacyRoute(
  "v3/planned/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = v3Database();
    if (!db) return noDatabase();
    const numericId = Number((await params).id);
    if (!Number.isInteger(numericId)) return bad("invalid id");
    const body = (await request.json().catch(() => null)) as { status?: unknown } | null;
    const status = body?.status as PlannedStatus | undefined;
    if (!status || !PLANNED_STATUSES.includes(status)) return bad("unknown status");
    try {
      const done = await setPlannedStatus(db, v3WorkspaceId(request), numericId, status);
      return done
        ? NextResponse.json({ success: true })
        : NextResponse.json({ error: "not found", code: "not-found" }, { status: 404 });
    } catch (error) {
      if (error instanceof PlannedError) return failure(error);
      throw error;
    }
  },
);

export const DELETE = defineLegacyRoute(
  "v3/planned/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = v3Database();
    if (!db) return noDatabase();
    const numericId = Number((await params).id);
    if (!Number.isInteger(numericId)) return bad("invalid id");
    try {
      const done = await deletePlannedItem(db, v3WorkspaceId(request), numericId);
      return done
        ? NextResponse.json({ success: true })
        : NextResponse.json({ error: "not found", code: "not-found" }, { status: 404 });
    } catch (error) {
      if (error instanceof PlannedError) return failure(error);
      throw error;
    }
  },
);
