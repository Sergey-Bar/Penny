import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import pkg from "../../../../package.json";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const POSTGRES_TIMEOUT_MS = 2_000;

async function postgresState(): Promise<{ up: boolean; hasDb: boolean }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const pg = v3Database();
    if (!pg) return { up: false, hasDb: false };
    const result = await Promise.race([
      pg.query<{ hasDb: boolean }>('SELECT EXISTS (SELECT 1 FROM workspaces LIMIT 1) AS "hasDb"'),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), POSTGRES_TIMEOUT_MS);
      }),
    ]);
    const hasDb = result.rows?.[0]?.hasDb === true;
    return { up: true, hasDb };
  } catch {
    return { up: false, hasDb: false };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Liveness only: PostgreSQL answers a cheap query within the timeout. SECURITY.md promises exactly
 * these three fields: no table counts, no provider names, no connection strings or paths.
 */
export const GET = handle("health", async () => {
  const { up, hasDb } = await postgresState();
  return NextResponse.json(
    {
      ok: up,
      version: pkg.version,
      hasDb: up && hasDb, // kept for older callers
    },
    { status: up ? 200 : 503 },
  );
});
