import { positiveIdString } from "@/server/lib/api-input";
import "server-only";

import { NextResponse } from "next/server";
import { handle, ApiError } from "@/server/lib/api-error";
import { requireOpsAdmin } from "@/server/lib/ops-auth";
import { requireV3Database } from "@/server/v3/db";
import { cancelJob, getJob } from "@/server/jobs/queue";
import { currentRequestId } from "@/server/lib/request-context";

export const POST = handle(
  "ops/jobs/[id]/cancel",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    requireOpsAdmin(request);
    const { id } = await params;
    const jobId = positiveIdString(id);
    if (jobId == null) throw new ApiError("invalid id", 400);
    const client = requireV3Database();
    const job = await getJob(client, jobId);
    if (!job) throw new ApiError("not found", 404);
    if (!(await cancelJob(client, jobId)))
      throw new ApiError("Only a queued or leased job can be cancelled", 409);
    await client.query(
      `INSERT INTO audit_log
         (workspace_id, actor, action, entity_type, entity_id, request_id, before_json)
       VALUES ($1::int, 'admin', 'job.cancel', 'jobs', $2::text, $3::text, $4)`,
      [
        job.workspace_id,
        String(jobId),
        currentRequestId() ?? null,
        JSON.stringify({ type: job.type, status: job.status }),
      ],
    );
    return NextResponse.json({ success: true, id: jobId, status: "cancelled" });
  },
);
