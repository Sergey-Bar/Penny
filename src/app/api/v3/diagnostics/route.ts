import { NextResponse } from "next/server";
import { collectDiagnostics } from "@penny/db";
import { israelToday } from "@/lib/dates";
import { handle } from "@/server/lib/api-error";
import { requireV3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v3/diagnostics", async (request: Request) => {
  const db = requireV3Database();
  const bundle = await collectDiagnostics(db, v3WorkspaceId(request), {
    actor: request.headers.get("x-penny-user"),
  });
  const stamp = israelToday();
  return new NextResponse(JSON.stringify(bundle, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="penny-diagnostics-${stamp}.json"`,
      "cache-control": "no-store",
    },
  });
});
