import "server-only";

import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { isKeyLocked } from "@/server/lib/encryption";
import { checkV3Readiness } from "@/server/v3/ops/readiness";

export const dynamic = "force-dynamic";

/**
 * Cheap and secret-free readiness: the PostgreSQL probe checks database, migrations, schema
 * version, role, indexes, worker heartbeat and backup age. A locked app is a valid running state.
 */
export const GET = handle("health/ready", async () => {
  const locked = isKeyLocked();
  const result = await checkV3Readiness();
  return NextResponse.json(
    { ...result, locked },
    { status: result.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
});
