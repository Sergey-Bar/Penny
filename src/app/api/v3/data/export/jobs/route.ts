import { createExportJob, failExportJob, listExportJobs } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { sendExportBundleJob } from "@/server/v3/jobs";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/data/export/jobs",
  method: "GET",
  roles: ["admin"],
  handler: async ({ client, workspace }) => ({
    jobs: await listExportJobs(client, workspace.workspaceId),
  }),
});

/**
 * Queues an Exit bundle job. The job row commits in its own transaction before the typed job is
 * sent, so the worker can never pick up a job whose row is not visible yet.
 */
export const POST = defineRoute({
  route: "v3/data/export/jobs",
  method: "POST",
  roles: ["admin"],
  transaction: false,
  idempotent: false,
  requireIdempotencyKey: false,
  status: 202,
  handler: async ({ client, workspace, request }) => {
    const actor = request.headers.get("x-penny-user")?.slice(0, 120) || "user";
    const job = await createExportJob(client, workspace.workspaceId, actor);
    try {
      await sendExportBundleJob({
        jobId: job.id,
        workspaceId: workspace.workspaceId,
        requestedBy: actor,
      });
    } catch (error) {
      await failExportJob(
        client,
        workspace.workspaceId,
        job.id,
        "Could not queue the export job",
      ).catch(() => null);
      throw error;
    }
    return { job };
  },
});
