import { getInboxDocument } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/inbox/[id]",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) throw new ApiError("invalid id", 400, "bad_request");
    const document = await getInboxDocument(client, workspace.workspaceId, id);
    if (!document) throw new ApiError("not found", 404, "not_found");
    return { document };
  },
});
