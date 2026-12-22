import { z } from "zod";
import {
  getTransactionContext,
  setTransactionNeedsReview,
  softDeleteTransaction,
  updateTransactionMetadata,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";
const paramsSchema = z.object({ id: z.coerce.number().int().positive() });

export const GET = defineRoute({
  route: "v3/transactions/[id]",
  method: "GET",
  params: paramsSchema,
  handler: async ({ client, workspace, params }) => {
    const row = await getTransactionContext(client, workspace.workspaceId, params.id);
    if (!row) throw new ApiError("not found", 404, "not_found");
    return row;
  },
});

export const PATCH = defineRoute({
  route: "v3/transactions/[id]",
  method: "PATCH",
  params: paramsSchema,
  idempotent: true,
  handler: async ({ client, workspace, params, body }) => {
    const raw = (body ?? {}) as Record<string, unknown>;
    if (typeof raw.needsReview === "boolean") {
      await setTransactionNeedsReview(client, workspace.workspaceId, params.id, raw.needsReview);
    }
    if ("tags" in raw || "owner" in raw) {
      await updateTransactionMetadata(
        client,
        workspace.workspaceId,
        params.id,
        raw as { tags?: string[]; owner?: string | null },
      );
    }
    return { success: true };
  },
});

export const DELETE = defineRoute({
  route: "v3/transactions/[id]",
  method: "DELETE",
  params: paramsSchema,
  idempotent: true,
  handler: async ({ client, workspace, params }) => {
    const ok = await softDeleteTransaction(client, workspace.workspaceId, params.id);
    if (!ok) throw new ApiError("not found", 404, "not_found");
    return { success: true };
  },
});
