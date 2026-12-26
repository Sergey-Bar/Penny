import { matchInboxDocument } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString, safePositiveInt } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/documents/[id]/match",
  method: "POST",
  idempotent: true,
  handler: async ({ client, workspace, params, body }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("invalid id", 400, "bad_request");
    const transactionId = safePositiveInt(
      (body as { transactionId?: unknown } | null)?.transactionId,
    );
    if (transactionId === null) throw new ApiError("transactionId is required", 400, "bad_request");
    const document = await matchInboxDocument(client, workspace.workspaceId, id, transactionId);
    if (!document) throw new ApiError("document or transaction not found", 404, "not_found");
    return { ok: true, document };
  },
});
