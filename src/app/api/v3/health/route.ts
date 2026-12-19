import { NextResponse } from "next/server";
import { defineRoute } from "@/server/v3/http/define-route";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/health",
  method: "GET",
  workspace: "none",
  requiresDatabase: false,
  handler: async () => {
    const db = v3Database();
    if (!db) {
      return NextResponse.json(
        { ok: false, database: "unconfigured", code: "postgres_not_configured" },
        { status: 503 },
      );
    }
    try {
      const row = await db.get<{ version: string }>(
        "SELECT current_setting('server_version') AS version",
      );
      return NextResponse.json({ ok: true, database: "postgres", version: row?.version ?? null });
    } catch {
      return NextResponse.json({ ok: false, database: "unreachable" }, { status: 503 });
    }
  },
});
