import { listDeletedTransactions, purgeDeletedTransactions, restoreTransaction } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { safePositiveInt } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/trash",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    transactions: await listDeletedTransactions(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/trash",
  method: "POST",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as { action?: unknown; id?: unknown };
    if (raw.action === "purge")
      return { purged: await purgeDeletedTransactions(client, workspace.workspaceId) };
    const id = safePositiveInt(raw.id);
    if (raw.action !== "restore" || id == null)
      throw new ApiError("action must be restore or purge", 400, "bad_request");
    const restored = await restoreTransaction(client, workspace.workspaceId, id);
    if (!restored) throw new ApiError("not found", 404, "not_found");
    return { success: true };
  },
});
