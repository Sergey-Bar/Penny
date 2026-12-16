import "server-only";

import { createPgClient, type SqlClient } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";

declare global {
  var __pennyV3Db: SqlClient | undefined;
}

export function v3Database(): SqlClient | null {
  const url = process.env.PENNY_DATABASE_URL;
  if (!url) return null;
  if (!globalThis.__pennyV3Db) {
    globalThis.__pennyV3Db = createPgClient({
      connectionString: url,
      max: Number(process.env.PENNY_DB_POOL ?? 8),
      applicationName: "penny-v3-api",
    });
  }
  return globalThis.__pennyV3Db;
}

export function requireV3Database(): SqlClient {
  const db = v3Database();
  if (!db) throw new ApiError("PostgreSQL is not configured", 503, "db_unavailable");
  return db;
}

export function v3WorkspaceId(request: Request): string {
  const header = request.headers.get("x-workspace-id")?.trim();
  const candidate = header || process.env.PENNY_WORKSPACE_ID || "1";
  return /^\d+$/.test(candidate) ? candidate : "1";
}
