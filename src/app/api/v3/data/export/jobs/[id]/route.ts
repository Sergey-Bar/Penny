import { getExportJob } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/data/export/jobs/[id]",
  method: "GET",
  roles: ["admin"],
  handler: async ({ client, workspace, params }) => {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) throw new ApiError("bad id", 400, "bad_request");
    const job = await getExportJob(client, workspace.workspaceId, id);
    if (!job) throw new ApiError("not found", 404, "not_found");
    return { job };
  },
});
