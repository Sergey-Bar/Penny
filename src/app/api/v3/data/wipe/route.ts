import { NextResponse } from "next/server";
import { wipeWorkspaceData } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { upsertOutboxEventForWipe } from "@/server/v3/ops/wipe";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/data/wipe",
  method: "POST",
  roles: ["admin"],
  handler: async ({ client, workspace, body }) => {
    const outcome = await wipeWorkspaceData(client, workspace.workspaceId, body, {
      beforeDelete: () => upsertOutboxEventForWipe(client, workspace.workspaceId),
    });
    if (outcome.kind === "blocked") {
      return NextResponse.json(
        { error: "type delete or מחיקה to confirm", code: "bad_request" },
        { status: 400 },
      );
    }
    return NextResponse.json(outcome.kind === "preview" ? outcome.preview : outcome.result);
  },
});
