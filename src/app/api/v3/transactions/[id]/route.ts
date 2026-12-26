import { z } from "zod";
import {
  getAppSettings,
  getTransactionContext,
  setTransactionNeedsReview,
  softDeleteTransaction,
  updateTransactionMetadata,
} from "@penny/db";
import { isValidOwner, normalizeTag } from "@/lib/tags";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { positiveIdParamsSchema } from "@/server/v3/http/id-params";

export const dynamic = "force-dynamic";
const paramsSchema = positiveIdParamsSchema;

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
    let tags: string[] | undefined;
    if ("tags" in raw) {
      if (!Array.isArray(raw.tags) || raw.tags.length > 20)
        throw new ApiError("tags must be a list of up to 20", 400, "bad_request");
      const clean = raw.tags.map(normalizeTag);
      if (clean.some((tag) => tag == null)) throw new ApiError("invalid tag", 400, "bad_request");
      tags = [...new Set(clean as string[])];
    }
    let owner: string | null | undefined;
    if ("owner" in raw) {
      if (raw.owner === null) owner = null;
      else {
        const settings = await getAppSettings(client, workspace.workspaceId);
        const memberIds = settings.household.members.map((member) => member.id);
        if (!isValidOwner(raw.owner, memberIds))
          throw new ApiError("owner must be a household member or shared", 400, "bad_request");
        owner = raw.owner;
      }
    }
    if (tags !== undefined || owner !== undefined) {
      const metadata: { tags?: string[]; owner?: string | null } = {};
      if (tags !== undefined) metadata.tags = tags;
      if (owner !== undefined) metadata.owner = owner;
      await updateTransactionMetadata(client, workspace.workspaceId, params.id, metadata);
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
