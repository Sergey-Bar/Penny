import { listPendingFiles, type PendingStatus } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/import/pending",
  method: "GET",
  roles: ["admin", "editor"],
  handler: async ({ client, workspace, request }) => {
    const status = new URL(request.url).searchParams.get("status");
    const allowed =
      status === "all" || status === "ignored" || status === "imported" || status === "failed";
    return {
      files: await listPendingFiles(
        client,
        workspace.workspaceId,
        allowed ? (status as PendingStatus | "all") : "pending",
      ),
    };
  },
});
