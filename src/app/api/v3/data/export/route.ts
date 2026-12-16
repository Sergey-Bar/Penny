import { NextResponse } from "next/server";
import { israelToday } from "@/lib/dates";
import { exportWorkspaceData } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { requireV3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v3/data/export", async (request: Request) => {
  const db = requireV3Database();
  const data = await exportWorkspaceData(
    db,
    v3WorkspaceId(request),
    request.headers.get("x-penny-user"),
  );
  const stamp = israelToday();
  return new NextResponse(JSON.stringify(data), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="penny-workspace-${stamp}.json"`,
      "cache-control": "no-store",
    },
  });
});
