import { getInboxDocument, setInboxDocumentStatus } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/inbox/[id]",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("invalid id", 400, "bad_request");
    const document = await getInboxDocument(client, workspace.workspaceId, id);
    if (!document) throw new ApiError("not found", 404, "not_found");
    return { document };
  },
});

/** Body: { action: "approve" | "ignore" }. Both are idempotent and write one audit row. */
export const PATCH = defineRoute({
  route: "v3/inbox/[id]",
  method: "PATCH",
  idempotent: true,
  handler: async ({ client, workspace, params, body }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("invalid id", 400, "bad_request");
    const action = (body as { action?: unknown } | null)?.action;
    if (action !== "approve" && action !== "ignore")
      throw new ApiError("action must be approve or ignore", 400, "bad_request");
    const status = action === "approve" ? "approved" : "rejected";
    const document = await setInboxDocumentStatus(client, workspace.workspaceId, id, status);
    if (!document) throw new ApiError("not found", 404, "not_found");
    return { ok: true, status: document.status, document };
  },
});
