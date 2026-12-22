import { NextResponse } from "next/server";
import { syncConflictResolutionSchema } from "@penny/contracts";
import { resolveWorkspaceConflict } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/sync/conflicts/[id]/resolve",
  method: "POST",
  handler: async ({ client, workspace, params, body }) => {
    const parsed = syncConflictResolutionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError("resolution must be accept_local or keep_server", 400, "bad_request");
    }
    const outcome = await resolveWorkspaceConflict(
      client,
      workspace.workspaceId,
      params.id,
      parsed.data.resolution,
      "user",
    );
    if (outcome.moved) {
      return NextResponse.json(
        {
          error: "The entity changed again; refresh the conflict before deciding",
          code: "conflict_moved",
          serverVersion: outcome.serverVersion,
        },
        { status: 409 },
      );
    }
    return outcome.result;
  },
});
