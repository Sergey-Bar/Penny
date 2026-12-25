import { applyInboxDocument } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/documents/[id]/apply",
  method: "POST",
  idempotent: true,
  handler: async ({ client, workspace, params }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("invalid id", 400, "bad_request");
    const document = await applyInboxDocument(client, workspace.workspaceId, id);
    if (!document) throw new ApiError("not found", 404, "not_found");
    return { ok: true, document };
  },
});
