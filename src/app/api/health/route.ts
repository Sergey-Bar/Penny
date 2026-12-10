import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import type Database from "better-sqlite3";
import fs from "node:fs";
import pkg from "../../../../package.json";
import path from "node:path";
import { dataDir } from "@/server/lib/data-dir";
import { probeDatabase } from "@/server/db/encryption";

export const dynamic = "force-dynamic";

type DatabaseCheck =
  | { state: "empty" } // first run: no database yet is normal, not a failure
  | { state: "ok"; tables: number }
  | { state: "corrupt"; detail: string }
  | { state: "unreadable"; detail: string };

function databaseFile(): string | undefined {
  const dir = dataDir();
  const file = path.join(dir, "penny.db");
  return fs.existsSync(file) ? file : undefined;
}

/**
 * Liveness only: opens the database read-only and lists its tables. Never writes. The deep
 * `quick_check` lives in the readiness probe, so this stays cheap enough for the 30-second
 * container healthcheck.
 */
function inspect(file: string): DatabaseCheck {
  let probe: Database.Database | undefined;
  try {
    probe = probeDatabase(file);
    const { tables } = probe
      .prepare("SELECT count(*) AS tables FROM sqlite_master WHERE type = 'table'")
      .get() as { tables: number };
    return { state: "ok", tables };
  } catch (err) {
    return { state: "unreadable", detail: err instanceof Error ? err.message : String(err) };
  } finally {
    try {
      probe?.close();
    } catch {
      // A probe that cannot close has already been reported by the state above.
    }
  }
}

function checkDatabase(): DatabaseCheck {
  const file = databaseFile();
  if (!file) return { state: "empty" };
  return inspect(file);
}

export const GET = handle("health", () => {
  const database = checkDatabase();
  // Always 200: the setup script and the service wrapper read `ok` and expect a body even
  // when the database is the thing that is broken.
  // SECURITY.md promises exactly these three fields: no table counts, no provider names,
  // no filesystem paths (an error message from SQLite can contain the database path).
  return NextResponse.json({
    ok: database.state === "ok" || database.state === "empty",
    version: pkg.version,
    hasDb: database.state !== "empty", // kept for older callers
  });
});
