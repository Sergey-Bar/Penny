import { NextResponse } from "next/server";
import { wipeWorkspaceData } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { requireV3Database, v3WorkspaceId } from "@/server/v3/db";
import { dumpPostgres } from "@/server/v3/pg-dump";

export const dynamic = "force-dynamic";

export const POST = handle("v3/data/wipe", async (request: Request) => {
  const db = requireV3Database();
  const body = await request.json().catch(() => null);
  const outcome = await wipeWorkspaceData(db, v3WorkspaceId(request), body, {
    beforeDelete: () => dumpPostgres("before-wipe"),
  });
  if (outcome.kind === "blocked") {
    return NextResponse.json(
      { error: "type delete or מחיקה to confirm", code: "bad_request" },
      { status: 400 },
    );
  }
  return NextResponse.json(outcome.kind === "preview" ? outcome.preview : outcome.result);
});
