import { NextResponse } from "next/server";
import { collectDiagnostics } from "@penny/db";
import { israelToday } from "@/lib/dates";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/diagnostics",
  method: "GET",
  roles: ["admin"],
  readOnly: false,
  handler: async ({ client, workspace, request }) => {
    const bundle = await collectDiagnostics(client, workspace.workspaceId, {
      actor: request.headers.get("x-penny-user") ?? workspace.principal.id,
    });
    const stamp = israelToday();
    return new NextResponse(JSON.stringify(bundle, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="penny-diagnostics-${stamp}.json"`,
        "cache-control": "no-store",
      },
    });
  },
});
