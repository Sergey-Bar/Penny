import { NextResponse } from "next/server";
import { getCategoryDetail } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const GET = defineLegacyRoute(
  "v3/categories/[id]/detail",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = v3Database();
    if (!db)
      return NextResponse.json(
        { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
        { status: 503 },
      );
    const id = Number((await params).id);
    if (!Number.isFinite(id))
      return NextResponse.json({ error: "invalid id", code: "bad_request" }, { status: 400 });
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from") ?? undefined;
    const to = searchParams.get("to") ?? undefined;
    if ((from !== undefined && !ISO_DATE.test(from)) || (to !== undefined && !ISO_DATE.test(to)))
      return NextResponse.json(
        { error: "from and to must be YYYY-MM-DD", code: "bad_request" },
        { status: 400 },
      );
    const detail = await getCategoryDetail(db, v3WorkspaceId(request), id, { from, to });
    if (!detail) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(detail);
  },
);
