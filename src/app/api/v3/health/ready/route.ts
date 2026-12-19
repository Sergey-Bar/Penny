import { NextResponse } from "next/server";
import { defineRoute } from "@/server/v3/http/define-route";
import { checkV3Readiness } from "@/server/v3/ops/readiness";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/health/ready",
  method: "GET",
  workspace: "none",
  requiresDatabase: false,
  handler: async () => {
    const result = await checkV3Readiness();
    return NextResponse.json(result, {
      status: result.ok ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    });
  },
});
