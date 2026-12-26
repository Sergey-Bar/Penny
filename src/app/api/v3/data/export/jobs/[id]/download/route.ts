import fs from "node:fs";
import { NextResponse } from "next/server";
import { getExportJob } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { exportFilePath } from "@/server/v3/exit-bundle";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** Downloads a finished Exit bundle with its checksum and format in response headers. */
export const GET = defineRoute({
  route: "v3/data/export/jobs/[id]/download",
  method: "GET",
  roles: ["admin"],
  handler: async ({ client, workspace, params }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("bad id", 400, "bad_request");
    const job = await getExportJob(client, workspace.workspaceId, id);
    if (!job) throw new ApiError("not found", 404, "not_found");
    if (job.status !== "done" || !job.fileName)
      throw new ApiError("Export bundle is not ready", 409, "conflict");
    const file = exportFilePath(job.fileName);
    if (!file || !fs.existsSync(file))
      throw new ApiError("Export bundle file is missing", 404, "not_found");
    const bytes = fs.readFileSync(file);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="${job.fileName}"`,
        "content-length": String(bytes.length),
        "cache-control": "no-store",
        "x-penny-export-format": job.format,
        "x-penny-export-sha256": job.sha256 ?? "",
        "x-penny-export-size": String(job.sizeBytes ?? bytes.length),
      },
    });
  },
});
