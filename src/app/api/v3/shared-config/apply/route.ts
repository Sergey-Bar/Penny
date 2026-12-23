import { z } from "zod";
import { defineRoute } from "@/server/v3/http/define-route";
import { runSharedConfigImport } from "@/server/v3/shared-config";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  snapshot: z.unknown(),
  mode: z.enum(["add-only", "prefer-import"]).optional(),
});

/** POST /api/v3/shared-config/apply — merge a snapshot into the workspace (nothing is deleted). */
export const POST = defineRoute({
  route: "v3/shared-config/apply",
  method: "POST",
  roles: ["admin", "editor"],
  idempotent: false,
  requireIdempotencyKey: false,
  body: bodySchema,
  handler: async ({ client, workspace, body, request }) =>
    runSharedConfigImport(
      "apply",
      client,
      workspace.workspaceId,
      { snapshot: body.snapshot, mode: body.mode ?? "add-only" },
      request.headers.get("x-penny-user")?.slice(0, 120) || "user",
    ),
});
