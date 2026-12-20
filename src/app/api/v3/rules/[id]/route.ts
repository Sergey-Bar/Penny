import { NextResponse } from "next/server";
import { deleteRule, RuleError } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const DELETE = defineLegacyRoute(
  "v3/rules/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = v3Database();
    if (!db) {
      return NextResponse.json(
        { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
        { status: 503 },
      );
    }
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id < 1)
      return NextResponse.json({ error: "Invalid id", code: "bad_request" }, { status: 400 });
    try {
      const removed = await deleteRule(db, v3WorkspaceId(request), id);
      return removed
        ? new NextResponse(null, { status: 204 })
        : NextResponse.json({ error: "not found", code: "not-found" }, { status: 404 });
    } catch (error) {
      if (error instanceof RuleError)
        return NextResponse.json({ error: error.message, code: error.code }, { status: 400 });
      throw error;
    }
  },
);
