import { NextResponse } from "next/server";
import { defineRoute } from "@/server/v3/http/define-route";
import { renderPrometheusMetrics } from "@/server/v3/ops/metrics";
import { requireOpsAdmin } from "@/server/lib/ops-auth";

export const dynamic = "force-dynamic";

/**
 * Protected v3 metrics: admin only (or the ops token). Labels are route/status/queue/class only;
 * no household value can reach this output.
 */
export const GET = defineRoute({
  route: "v3/metrics",
  method: "GET",
  workspace: "none",
  requiresDatabase: false,
  handler: async ({ request }) => {
    requireOpsAdmin(request);
    const body = renderPrometheusMetrics();
    return new NextResponse(body, {
      status: 200,
      headers: {
        "content-type": "text/plain; version=0.0.4; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  },
});
