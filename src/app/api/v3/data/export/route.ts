import { NextResponse } from "next/server";
import { israelToday } from "@/lib/dates";
import { exportWorkspaceData } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/data/export",
  method: "GET",
  roles: ["admin"],
  readOnly: false,
  handler: async ({ client, workspace, request }) => {
    const data = await exportWorkspaceData(
      client,
      workspace.workspaceId,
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
  },
});
