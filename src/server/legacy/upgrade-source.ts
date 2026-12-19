import "server-only";

import { databaseKey } from "@/server/db/encryption";

/**
 * The only bridge from the v3 startup into the v2.2 SQLite encryption module. It is loaded lazily
 * by the one-time legacy upgrade path only; v3 routes, services and workers never import it.
 */
export function legacySqliteKey(): string | undefined {
  try {
    return databaseKey();
  } catch {
    return process.env.PENNY_LEGACY_SQLITE_KEY ?? undefined;
  }
}
