import { z } from "zod";
import {
  createReviewConflict,
  listReviewConflicts,
  resolveReviewConflict,
  undoReviewConflict,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(["open", "resolved", "rejected"]).optional(),
  kind: z.enum(["restatement", "source_difference"]).optional(),
});

export const GET = defineRoute({
  route: "v3/finance360/sync-conflicts",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => ({
    conflicts: await listReviewConflicts(client, workspace.workspaceId, {
      status: query.status ?? "open",
      kind: query.kind,
    }),
  }),
});

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    kind: z.enum(["restatement", "source_difference"]).optional(),
    entityType: z.string().trim().min(1).max(60),
    entityId: z.string().trim().min(1).max(120),
    sourceA: z.string().trim().max(80).nullable().optional(),
    sourceB: z.string().trim().max(80).nullable().optional(),
    payload: z.unknown().optional(),
    reason: z.string().trim().max(300).nullable().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
  }),
  z.object({
    action: z.literal("resolve"),
    id: z.string().uuid(),
    resolution: z.enum(["update", "skip", "source_a", "source_b"]),
    undo: z.unknown().optional(),
  }),
  z.object({
    action: z.literal("undo"),
    id: z.string().uuid(),
  }),
]);

export const POST = defineRoute({
  route: "v3/finance360/sync-conflicts",
  method: "POST",
  roles: ["admin", "editor"],
  body: postSchema,
  idempotent: false,
  handler: async ({ client, workspace, body }) => {
    try {
      if (body.action === "create") {
        return await createReviewConflict(client, workspace.workspaceId, {
          kind: body.kind,
          entityType: body.entityType,
          entityId: body.entityId,
          sourceA: body.sourceA ?? null,
          sourceB: body.sourceB ?? null,
          payload: body.payload,
          reason: body.reason ?? null,
          expiresAt: body.expiresAt ?? null,
        });
      }
      if (body.action === "resolve") {
        if (body.resolution === "update" && body.undo === undefined) {
          throw new ApiError("Accepting an update needs an undo payload", 400, "undo_required");
        }
        return await resolveReviewConflict(
          client,
          workspace.workspaceId,
          body.id,
          body.resolution,
          body.undo,
        );
      }
      return await undoReviewConflict(client, workspace.workspaceId, body.id);
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});
