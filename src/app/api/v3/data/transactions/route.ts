import { withWorkspace } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const CONFIRM_DELETE_ALL = "delete-all-transactions";

/** DELETE /api/v3/data/transactions — destructive, requires explicit confirmation. */
export const DELETE = defineRoute({
  route: "v3/data/transactions",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const confirm = (body as { confirm?: unknown } | null)?.confirm;
    if (confirm !== CONFIRM_DELETE_ALL) throw new ApiError("confirm", 400, "bad_request");
    return withWorkspace(client, workspace.workspaceId, async (tx) => {
      const txCount = Number(
        (
          await tx.get<{ c: string }>(
            "SELECT COUNT(*)::text AS c FROM transactions WHERE workspace_id = $1",
            [workspace.workspaceId],
          )
        )?.c ?? 0,
      );
      const syncCount = Number(
        (
          await tx.get<{ c: string }>(
            "SELECT COUNT(*)::text AS c FROM sync_runs WHERE workspace_id = $1",
            [workspace.workspaceId],
          )
        )?.c ?? 0,
      );
      const memoryCount = Number(
        (
          await tx.get<{ c: string }>(
            "SELECT COUNT(*)::text AS c FROM merchant_categories WHERE workspace_id = $1",
            [workspace.workspaceId],
          )
        )?.c ?? 0,
      );
      await tx.query("DELETE FROM transactions WHERE workspace_id = $1", [workspace.workspaceId]);
      await tx.query("DELETE FROM sync_runs WHERE workspace_id = $1", [workspace.workspaceId]);
      await tx.query("DELETE FROM merchant_categories WHERE workspace_id = $1", [
        workspace.workspaceId,
      ]);
      await tx.query(
        `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json)
         VALUES ($1, 'user', 'data.transactions.delete', 'transactions', 'all', $2)`,
        [workspace.workspaceId, JSON.stringify({ txCount, syncCount, memoryCount })],
      );
      return { success: true, deleted: { txCount, syncCount, memoryCount } };
    });
  },
});
