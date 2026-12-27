import "server-only";

import { createPgClient, type SqlClient } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { resolveProfileName } from "@/lib/runtime-profile";

declare global {
  var __pennyV3Db: { url: string; client: SqlClient } | undefined;
  var __pennyV3OwnerDb: SqlClient | undefined;
}

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * The client requests use. After startup switches to the limited role (PENNY_DATABASE_APP_URL,
 * set by bootstrapV3), every query runs under row-level security; before that, or on a server
 * install that already connects as a limited role, it is PENNY_DATABASE_URL. Pools are created
 * lazily (never at import) so tests can inject a client and a clean shutdown closes both.
 */
function tlsVerifyFull(url: string): boolean {
  if (process.env.PENNY_DATABASE_SSL?.trim().toLowerCase() === "verify-full") return true;
  try {
    return new URL(url).searchParams.get("sslmode")?.toLowerCase() === "verify-full";
  } catch {
    return false;
  }
}

export function v3Database(): SqlClient | null {
  let profile: "desktop" | "server" | "cloud";
  try {
    profile = resolveProfileName(process.env);
  } catch {
    return null;
  }
  // Cloud never accepts owner credentials: only the pooled penny_app URL is read.
  const url =
    profile === "cloud"
      ? process.env.PENNY_DATABASE_APP_URL
      : (process.env.PENNY_DATABASE_APP_URL ?? process.env.PENNY_DATABASE_URL);
  if (!url) return null;
  if (globalThis.__pennyV3Db?.url !== url) {
    globalThis.__pennyV3Db = {
      url,
      client: createPgClient({
        connectionString: url,
        max: positiveInt(process.env.PENNY_DB_POOL, profile === "cloud" ? 2 : 8),
        applicationName: profile === "cloud" ? "penny-cloud-api" : "penny-v3-api",
        ...(tlsVerifyFull(url) ? { ssl: true } : {}),
      }),
    };
  }
  return globalThis.__pennyV3Db.client;
}

/** Closes and forgets both pools (tests, and a clean shutdown). */
export async function closeV3Databases(): Promise<void> {
  const app = globalThis.__pennyV3Db?.client;
  const owner = globalThis.__pennyV3OwnerDb;
  globalThis.__pennyV3Db = undefined;
  globalThis.__pennyV3OwnerDb = undefined;
  await Promise.all([app?.close(), owner?.close()]);
}

/** The schema owner's client: migrations, the legacy upgrade and other startup work only. */
export function v3OwnerDatabase(): SqlClient | null {
  try {
    if (resolveProfileName(process.env) === "cloud") return null;
  } catch {
    return null;
  }
  const url = process.env.PENNY_DATABASE_URL;
  if (!url) return null;
  globalThis.__pennyV3OwnerDb ??= createPgClient({
    connectionString: url,
    max: positiveInt(process.env.PENNY_DB_OWNER_POOL, 2),
    applicationName: "penny-v3-owner",
  });
  return globalThis.__pennyV3OwnerDb;
}

export function requireV3Database(): SqlClient {
  const db = v3Database();
  if (!db) throw new ApiError("PostgreSQL is not configured", 503, "postgres_not_configured");
  return db;
}

/** Readiness probe: a real round-trip to PostgreSQL within a bounded wait. */
export async function dbReady(timeoutMs = 2_000): Promise<{
  ok: boolean;
  code: "ok" | "postgres_not_configured" | "db_unavailable";
  latencyMs?: number;
}> {
  const db = v3Database();
  if (!db) return { ok: false, code: "postgres_not_configured" };
  const started = performance.now();
  try {
    await withTimeout(db.query("SELECT 1"), timeoutMs);
    return { ok: true, code: "ok", latencyMs: Math.round((performance.now() - started) * 10) / 10 };
  } catch {
    return { ok: false, code: "db_unavailable" };
  }
}

export function v3WorkspaceId(request: Request): string {
  const header = request.headers.get("x-workspace-id")?.trim();
  if (!header || !/^\d+$/.test(header)) {
    throw new ApiError("Workspace access denied", 403, "workspace_access_denied");
  }
  return header;
}
