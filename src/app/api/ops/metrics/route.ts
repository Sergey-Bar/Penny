import "server-only";

import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { requireOpsAdmin } from "@/server/lib/ops-auth";
import { snapshotMetrics } from "@/server/observability/metrics";

export const dynamic = "force-dynamic";

export const GET = handle("ops/metrics", async (request: Request) => {
  requireOpsAdmin(request);
  const url = new URL(request.url);
  const days = Math.min(90, Math.max(1, Number(url.searchParams.get("days")) || 7));
  const rows = snapshotMetrics(days);
  return NextResponse.json({
    days,
    metrics: rows,
  });
});
