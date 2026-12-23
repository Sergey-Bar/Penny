import { exportBundleJob, sendTypedJobFromConnection, type ExportBundlePayload } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";

function connectionString(): string | null {
  return process.env.PENNY_DATABASE_URL ?? process.env.PENNY_DATABASE_APP_URL ?? null;
}

/**
 * Queues an Exit bundle job from the HTTP process. The connection and the typed delivery live in
 * @penny/db; this layer only maps missing configuration or queue failures to a service error.
 */
export async function sendExportBundleJob(payload: ExportBundlePayload): Promise<void> {
  const url = connectionString();
  if (!url) throw new ApiError("Background jobs are not configured", 503, "jobs_unavailable");
  try {
    await sendTypedJobFromConnection(url, {
      definition: exportBundleJob,
      data: payload,
      idempotencyKey: `export_bundle:${payload.jobId}`,
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error(
      "[penny-jobs] could not queue export_bundle:",
      error instanceof Error ? error.message : "unknown",
    );
    throw new ApiError("Could not queue the export job", 503, "jobs_unavailable");
  }
}
