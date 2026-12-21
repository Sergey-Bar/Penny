import { listReceipts } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/transactions/[id]/receipts",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const id = Number(params.id);
    if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError("invalid id", 400, "bad_request");
    return { receipts: await listReceipts(client, workspace.workspaceId, id) };
  },
});
