import { deleteImportBatch, getImportBatch, listImportBatchRows, resolveBatchId } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

async function refOf(params: Record<string, string>): Promise<string> {
  const value = String(params.id ?? "").trim();
  if (!/^(batch-|sync-|sheet-)?\d+$/.test(value))
    throw new ApiError("invalid batch", 400, "notFound");
  return value;
}

export const GET = defineRoute({
  route: "v3/import/batch/[id]",
  method: "GET",
  roles: ["admin", "editor"],
  handler: async ({ client, workspace, params }) => {
    const id = await resolveBatchId(client, workspace.workspaceId, await refOf(params));
    if (id == null) throw new ApiError("Batch not found", 404, "notFound");
    const batch = await getImportBatch(client, workspace.workspaceId, id);
    if (!batch) throw new ApiError("Batch not found", 404, "notFound");
    return {
      batch,
      account: null,
      rows: await listImportBatchRows(client, workspace.workspaceId, id),
      canUndo: batch.status !== "undone",
    };
  },
});

export const DELETE = defineRoute({
  route: "v3/import/batch/[id]",
  method: "DELETE",
  roles: ["admin", "editor"],
  idempotent: true,
  handler: async ({ client, workspace, params, request }) => {
    if (new URL(request.url).searchParams.get("confirm") !== "1")
      throw new ApiError("confirm=1 is required", 400, "confirmRequired");
    const id = await resolveBatchId(client, workspace.workspaceId, await refOf(params));
    if (id == null) throw new ApiError("Batch not found", 404, "notFound");
    return deleteImportBatch(client, workspace.workspaceId, id);
  },
});
